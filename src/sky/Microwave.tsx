import { coldSpot } from "./profile";
import { useEffect, useRef, useState } from "react";
import { renderSky, skyAt, patchAt, skyPosition } from "./healpix";
import { loadMap, size, type Layer, type Center } from "./planck";
import wmap from "../../reports/wmap.json";
import planck from "../../reports/planck.json";
import { Frequencies } from "./Frequencies";
import { Matched } from "./Matched";
import { Spectra } from "./Spectra";
import "./sky.css";
const layers = {
  WMAP: "WMAP · ΔT",
  I_STOKES: "Planck · ΔT",
  Q_STOKES: "Planck · Q",
  U_STOKES: "Planck · U",
};
export type Sightline = { name: string; lon: number; lat: number };
export function Microwave({
  sightline,
  close,
  fromHorizon,
  cold,
}: {
  close: () => void;
  sightline?: Sightline;
  fromHorizon?: boolean;
  cold?: boolean;
}) {
  const [resetId, resetPair] = useState(0);
  const ref = useRef<HTMLCanvasElement>(null);
  const [layer, choose] = useState<Layer>("WMAP"),
    [chart, plot] = useState<false | "power" | "matched" | "bands">(
      cold || sightline ? "matched" : false,
    ),
    [mask, showMask] = useState(false);
  const [center, zoom] = useState<Center>(),
    [local, move] = useState([0.5, 0.5]);
  const [values, set] = useState<Float32Array>(),
    [error, fail] = useState(false),
    [offset, turn] = useState(sightline?.lon ?? (cold ? coldSpot.lon : 0)),
    [range, scale] = useState(250),
    [global, select] = useState(
      sightline
        ? skyPosition(sightline.lon, sightline.lat, sightline.lon)
        : cold
          ? skyPosition(coldSpot.lon, coldSpot.lat, coldSpot.lon)
          : [0.5, 0.5],
    );
  const satellite = layer !== "WMAP",
    pol = layer === "Q_STOKES" || layer === "U_STOKES",
    source = satellite ? planck : wmap;
  const xy = center ? local : global,
    full = skyAt(global[0], global[1], offset)!;
  const ix = Math.floor(xy[0] * size),
    iy = Math.floor(xy[1] * size);
  const point = center
    ? patchAt(center.lon, center.lat, (ix + 0.5) / size, (iy + 0.5) / size)
    : full;
  const multiplier = satellite ? 1e6 : 1000;
  const temp = values
    ? values[center ? iy * size + ix : point.index] * multiplier
    : NaN;
  useEffect(() => {
    const ctrl = new AbortController();
    set(undefined);
    fail(false);
    loadMap(layer, ctrl.signal, center)
      .then((data) => {
        if (!ctrl.signal.aborted) set(data);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [layer, center]);
  useEffect(() => {
    if (ref.current && values && !chart)
      renderSky(
        ref.current.getContext("2d")!,
        values,
        offset,
        range,
        multiplier,
        mask,
        !!center,
      );
  }, [values, offset, range, multiplier, mask, center, chart]);
  function aim(x: number, y: number) {
    if (center) {
      if (x >= 0 && y >= 0 && x < 1 && y < 1) move([x, y]);
    } else if (skyAt(x, y, offset)) select([x, y]);
  }
  return (
    <div className="microwave" role="dialog" aria-label="Microwave sky">
      <div className="skyhead">
        <div>
          <small>THE OBSERVATORY / MICROWAVE SKY</small>
          <h1>
            {chart === "bands"
              ? "The Milky Way in microwaves"
              : chart === "matched"
                ? "One sky, two missions"
                : chart
                  ? "The sound of the early universe"
                  : "The oldest light we can see"}
          </h1>
        </div>
        <button autoFocus onClick={close}>
          ← {fromHorizon ? "Observable universe" : "Cosmic atlas"}
        </button>
      </div>
      {sightline && (
        <p>
          Survey direction · {sightline.name} · ℓ {sightline.lon.toFixed(2)}° ·
          b {sightline.lat.toFixed(2)}°{" "}
          <button
            onClick={() => {
              zoom(undefined);
              plot("matched");
              resetPair((n) => n + 1);
              turn(sightline.lon);
              select(skyPosition(sightline.lon, sightline.lat, sightline.lon));
            }}
          >
            Return to sightline
          </button>{" "}
          Shared direction alone does not imply a physical association.
        </p>
      )}
      <div className="skyTabs">
        {(Object.keys(layers) as Layer[]).map((key) => (
          <button
            key={key}
            aria-pressed={!chart && layer === key}
            onClick={() => {
              plot(false);
              if (key === layer) return;
              set(undefined);
              choose(key);
              scale(key === "Q_STOKES" || key === "U_STOKES" ? 25 : 250);
              if (key === "WMAP") {
                zoom(undefined);
                showMask(false);
              }
            }}
          >
            {layers[key]}
          </button>
        ))}
        <button aria-pressed={chart === "bands"} onClick={() => plot("bands")}>
          Frequencies
        </button>
        <button
          aria-pressed={chart === "matched"}
          onClick={() => plot("matched")}
        >
          Compare missions
        </button>
        <button aria-pressed={chart === "power"} onClick={() => plot("power")}>
          Angular power
        </button>
      </div>
      {chart === "bands" ? (
        <Frequencies xy={global} select={select} offset={offset} turn={turn} />
      ) : chart === "matched" ? (
        <Matched
          key={resetId}
          cold={cold}
          xy={global}
          select={select}
          offset={offset}
          turn={turn}
        />
      ) : chart ? (
        <Spectra />
      ) : (
        <>
          <p>
            {pol
              ? "Scattering polarized the early light. Q and U measure signed components of linear polarization in local Galactic axes (COSMO convention). Noise contributes to the fine grain."
              : "About 380,000 years after the Big Bang, the universe became transparent. Blue and red show tiny departures from the average temperature of the microwave sky."}
          </p>
          {error ? (
            <p role="alert">
              Missing or damaged map. Run npm run{" "}
              {satellite ? "data:planck" : "data:sky"} and reopen this view.
            </p>
          ) : !values ? (
            <p role="status">Reading local sky pixels…</p>
          ) : (
            <div className={"skyMap" + (center ? " skyPatch" : "")}>
              <canvas
                ref={ref}
                width={center ? size : 1536}
                height={center ? size : 768}
                aria-label={
                  (center ? "10° Galactic detail" : "Galactic Mollweide map") +
                  ". Select a pixel or use arrow keys."
                }
                tabIndex={0}
                onKeyDown={(e) => {
                  const d = (
                    {
                      ArrowLeft: [-1, 0],
                      ArrowRight: [1, 0],
                      ArrowUp: [0, -1],
                      ArrowDown: [0, 1],
                    } as Record<string, number[]>
                  )[e.key];
                  if (d) {
                    e.preventDefault();
                    aim(
                      xy[0] + d[0] / (center ? size : 256),
                      xy[1] + d[1] / (center ? size : 128),
                    );
                  }
                }}
                onPointerDown={(e) => {
                  const r = e.currentTarget.getBoundingClientRect();
                  aim(
                    (e.clientX - r.left) / r.width,
                    (e.clientY - r.top) / r.height,
                  );
                }}
              />
              <span
                style={{ left: xy[0] * 100 + "%", top: xy[1] * 100 + "%" }}
              />
            </div>
          )}
          <div className="skyread" aria-live="polite">
            {values && (
              <>
                Galactic ℓ {point.lon.toFixed(3)}° · b {point.lat.toFixed(3)}
                °　/　HEALPix {point.index}　/{" "}
                {Number.isFinite(temp)
                  ? mask
                    ? "Accepted"
                    : (pol ? layer[0] : "ΔT") + " " + temp.toFixed(2) + " µK"
                  : satellite
                    ? "Masked"
                    : "Unavailable"}
              </>
            )}
          </div>
          <div className="skycontrols">
            {!center ? (
              <label>
                Central longitude{" "}
                <input
                  type="range"
                  min="0"
                  max="360"
                  value={offset}
                  onChange={(e) => turn(+e.target.value)}
                />
                {+offset.toFixed(2)}°
              </label>
            ) : (
              <span>10° field · NSIDE 2048</span>
            )}
            {mask ? (
              <span>Blue · accepted　 Slate · excluded</span>
            ) : (
              <>
                <span>−{range} µK</span>
                <div className="skygradient" />
                <span>+{range} µK</span>
                <label>
                  Contrast{" "}
                  <select
                    value={range}
                    onChange={(e) => scale(+e.target.value)}
                  >
                    {(pol ? [5, 15, 25, 50, 100] : [100, 250, 500]).map((r) => (
                      <option key={r} value={r}>
                        ±{r} µK
                      </option>
                    ))}
                  </select>
                </label>
              </>
            )}
          </div>
          {satellite ? (
            <>
              <div className="skyTabs">
                <button
                  onClick={() => {
                    set(undefined);
                    move([0.5, 0.5]);
                    zoom(center ? undefined : full);
                  }}
                >
                  {center ? "← Whole sky" : "Inspect 10° field"}
                </button>
                <button aria-pressed={mask} onClick={() => showMask(!mask)}>
                  Confidence mask
                </button>
                <span>
                  {planck.layers[layer].mask} ·{" "}
                  {(
                    (100 * planck.layers[layer].accepted) /
                    planck.pixels
                  ).toFixed(1)}
                  % of native sky retained
                </span>
              </div>
              <p>
                {center
                  ? "Each sample uses the nearest native SMICA pixel. Galactic north is up at the center."
                  : "Each overview pixel averages 16 native samples. One excluded sample masks the whole pixel. Select a direction to inspect the original resolution."}{" "}
                Slate gaps follow the confidence mask. Contrast affects display
                only.
              </p>
            </>
          ) : (
            <p>
              This five-band reconstruction reduces Galactic foregrounds. NASA
              cautions that features below about 10° have uncertain bias
              corrections. Contrast clips the display only.
            </p>
          )}
          <p>
            <a href={source.documentation} target="_blank" rel="noreferrer">
              {satellite
                ? "ESA Planck · SMICA PR3"
                : "NASA LAMBDA · WMAP Science Team · nine-year ILC DR5"}{" "}
              ↗
            </a>{" "}
            · Galactic NESTED · NSIDE {center ? 2048 : 512} ·{" "}
            <a href={source.url}>Original FITS</a>
          </p>
        </>
      )}
    </div>
  );
}
