import { useEffect, useRef, useState } from "react";
import { read } from "./planck";
import { renderSky, skyAt } from "./healpix";
import release from "../../reports/bands.json";
import "./frequencies.css";
const { bands, models } = release;
const components = [
  "Synchrotron",
  "Free-free",
  "Spinning dust",
  "Thermal dust",
];
const physics = [
  "Fast electrons spiral in the Milky Way’s magnetic field. Their emission is strongest in the lower WMAP bands.",
  "Electrons change course near ions in hot gas and radiate. Bright regions often trace ionized hydrogen.",
  "Tiny rotating grains can radiate microwaves. The peak frequency comes from the foreground fit and depends on its assumptions.",
  "Starlight heats interstellar dust grains. Their thermal glow strengthens toward the higher WMAP frequencies.",
];
const fits = [
  "Model c fits power laws for synchrotron, free-free and thermal dust without a spinning dust component.",
  "Model e adds spinning dust with a fixed spectral shift of 0.7 and fixes the synchrotron index at −3.",
  "Model f lets the synchrotron index vary across the sky and uses a spinning dust spectral shift of 0.84.",
  "Model g allows synchrotron emission to curve with frequency and uses a spinning dust spectral shift of 0.84.",
];
const titles = ["Observed sky", "Foregrounds", "Fit uncertainty"];
const n = 49152;
const format = (v: number) =>
  !Number.isFinite(v)
    ? "Excluded"
    : v !== 0 && Math.abs(v) < 0.01
      ? v.toPrecision(2)
      : v.toLocaleString("en-US", {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
const unit = ["µK thermodynamic", "µK antenna", "µK thermodynamic"];
const docs = ["maps_band_smth_r9_i_9yr_get", "mem_maps_info", "mcmc_maps_info"];
const limits = [
  [300, 3000, 150000],
  [100, 10000, 120000],
  [15, 100, 300],
  [100, 250, 500],
];
function stretch(transfer: number, limit: number) {
  if (transfer === 0)
    return (v: number) =>
      0.5 + (0.5 * Math.asinh(v / 75)) / Math.asinh(limit / 75);
  if (transfer === 3) return (v: number) => 0.5 + (0.5 * v) / limit;
  return (v: number) => Math.log1p(v) / Math.log1p(limit);
}
function reason(flag: number) {
  if (flag & 16) return "No fit was run";
  if (flag & 2) return "The chain failed its convergence test";
  if (flag & 1) return "The sampler could not choose a reliable step size";
  return "Invalid fit";
}
type Loaded = { key: number; maps: Float32Array[] };
export function Frequencies({
  xy,
  select,
  offset,
  turn,
}: {
  xy: number[];
  select: (xy: number[]) => void;
  offset: number;
  turn: (n: number) => void;
}) {
  const [mode, change] = useState(0),
    [band, tune] = useState(0),
    [component, split] = useState(0),
    [model, fit] = useState(2),
    [stat, measure] = useState(1);
  const [loaded, set] = useState<Loaded>(),
    [failed, fail] = useState(false);
  const [contrast, adjust] = useState(1);
  const canvas = useRef<HTMLCanvasElement>(null);
  const key = mode === 1 ? component + 1 : mode === 2 ? 5 : 0;
  useEffect(() => {
    const ctrl = new AbortController();
    fail(false);
    set(undefined);
    const files =
      key === 0
        ? bands.map((b) => b.observed)
        : key === 5
          ? models.map((m) => m.hash)
          : [
              ...bands.map((b) => b.foreground[key - 1]),
              ...(key === 3 ? [release.peak] : []),
            ];
    Promise.all(
      files.map((k) => read(k, key === 0 ? 3145728 : 196608, ctrl.signal)),
    )
      .then((maps) => {
        if (!ctrl.signal.aborted) set({ key, maps });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [key]);
  const maps = loaded?.key === key ? loaded.maps : undefined;
  const index = mode === 2 ? model : band,
    bits = [0, 4, 6][mode],
    mult = mode === 2 ? 1 : 1000;
  const point = skyAt(xy[0], xy[1], offset)!,
    pixel = point.index >> bits;
  const sequential = mode === 1 || (mode === 2 && stat === 1);
  const transfer = mode === 2 && stat !== 1 ? 3 : mode;
  const limit = limits[transfer][contrast];
  useEffect(() => {
    if (!maps || !canvas.current) return;
    const values =
      mode === 2 ? maps[index].subarray(stat * n, (stat + 1) * n) : maps[index];
    renderSky(
      canvas.current.getContext("2d")!,
      values,
      offset,
      1,
      mult,
      false,
      false,
      bits,
      stretch(transfer, limit),
      sequential,
    );
  }, [
    maps,
    index,
    mode,
    stat,
    offset,
    mult,
    bits,
    transfer,
    sequential,
    limit,
  ]);
  function aim(x: number, y: number) {
    if (skyAt(x, y, offset)) select([x, y]);
  }
  const series =
    maps
      ?.slice(0, mode === 2 ? 4 : 5)
      .map((m) => m[pixel + (mode === 2 ? stat * n : 0)] * mult) ?? [];
  const max = Math.max(
    0.000001,
    ...series.filter(Number.isFinite).map(Math.abs),
  );
  return (
    <div className="frequency">
      <div className="skyTabs">
        {titles.map((title, i) => (
          <button
            key={title}
            aria-pressed={mode === i}
            onClick={() => change(i)}
          >
            {title}
          </button>
        ))}
      </div>
      <div className="skyTabs">
        {(mode === 0
          ? bands.map((b) => b.name + " · " + b.ghz + " GHz")
          : mode === 1
            ? components
            : ["Chain mean", "Standard deviation", "Best fit"]
        ).map((title, i) => (
          <button
            key={title}
            aria-pressed={
              (mode === 0 ? band : mode === 1 ? component : stat) === i
            }
            onClick={() =>
              mode === 0 ? tune(i) : mode === 1 ? split(i) : measure(i)
            }
          >
            {title}
          </button>
        ))}
      </div>
      {failed ? (
        <p role="alert">
          Missing or damaged WMAP product. Run npm run data:bands and reopen
          this view.
        </p>
      ) : !maps ? (
        <p role="status">Reading WMAP maps…</p>
      ) : (
        <>
          <div className="frequencyLayout">
            <div>
              <div className="skyMap">
                <canvas
                  width="1536"
                  height="768"
                  tabIndex={0}
                  ref={canvas}
                  aria-label="WMAP frequency map"
                  onPointerDown={(e) => {
                    const r = e.currentTarget.getBoundingClientRect();
                    aim(
                      (e.clientX - r.left) / r.width,
                      (e.clientY - r.top) / r.height,
                    );
                  }}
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
                      aim(xy[0] + d[0] / 256, xy[1] + d[1] / 128);
                    }
                  }}
                />
                <span
                  style={{ left: xy[0] * 100 + "%", top: xy[1] * 100 + "%" }}
                />
              </div>
              <div className="skycontrols">
                <label>
                  Central longitude{" "}
                  <input
                    type="range"
                    min={0}
                    max={360}
                    value={offset}
                    onChange={(e) => turn(+e.target.value)}
                  />{" "}
                  {+offset.toFixed(2)}°
                </label>
                <span>
                  {sequential ? "0" : "−" + limit.toLocaleString("en-US")}
                </span>
                <div
                  className={"skygradient" + (sequential ? " emission" : "")}
                />
                <span>{limit.toLocaleString("en-US")} µK</span>
                <label>
                  Display range{" "}
                  <select
                    value={contrast}
                    onChange={(e) => adjust(+e.target.value)}
                  >
                    <option value={0}>Faint</option>
                    <option value={1}>Standard</option>
                    <option value={2}>Bright</option>
                  </select>
                </label>
              </div>
              <p>
                {
                  [
                    "Asinh",
                    "Logarithmic (1 + µK)",
                    "Logarithmic (1 + µK)",
                    "Linear",
                  ][transfer]
                }{" "}
                color scale · NSIDE {[512, 128, 64][mode]} · Galactic NESTED ·
                1° smoothing
              </p>
            </div>
            <div className="bandPanel">
              <small>
                {mode === 0
                  ? "WMAP INTENSITY"
                  : mode === 1
                    ? "MAXIMUM ENTROPY FIT"
                    : "CMB TEMPERATURE FIT"}
              </small>
              <h2>
                {mode === 0
                  ? bands[band].ghz + " GHz"
                  : mode === 1
                    ? components[component]
                    : ["Chain mean", "Standard deviation", "Best fit"][stat]}
              </h2>
              <div className="skyread" aria-live="polite">
                ℓ {point.lon.toFixed(2)}° · b {point.lat.toFixed(2)}°
              </div>
              <p>
                {unit[mode]} · Pixel {pixel}
              </p>
              {series.map((v, i) => (
                <button
                  className="spectrumRow"
                  key={i}
                  aria-pressed={i === index}
                  onClick={() => (mode === 2 ? fit(i) : tune(i))}
                >
                  <span>
                    {mode === 2
                      ? "Model " + models[i].name
                      : bands[i].ghz + " GHz"}
                  </span>
                  <span className="barWell">
                    <i
                      style={{
                        width:
                          (Number.isFinite(v) ? (100 * Math.abs(v)) / max : 0) +
                          "%",
                        background: v < 0 ? "#92caff" : "#efbc78",
                      }}
                    />
                  </span>
                  <strong>{format(v)}</strong>
                </button>
              ))}
              <p>
                Bars show absolute magnitude.{" "}
                {Math.abs(series[index]) > limit
                  ? "Map color clipped. The value above is unchanged."
                  : ""}
              </p>
              {mode === 1 && component === 2 && (
                <p>Fitted peak · {format(maps[5][pixel])} GHz</p>
              )}
              {mode === 2 && (
                <p>
                  {Number.isFinite(series[index])
                    ? `Mean ${format(maps[index][pixel])} ± ${format(maps[index][pixel + n])} µK (1σ)`
                    : `Excluded · chain flag ${maps[index][pixel + 3 * n]} · ${reason(maps[index][pixel + 3 * n])}`}
                </p>
              )}
            </div>
          </div>
          <p>
            {mode === 0
              ? "The five bands include the microwave background and emission along the line of sight. Select a band or any point on the sky. Frequencies are nominal band centers."
              : mode === 1
                ? physics[component] +
                  " These model estimates use antenna temperature. Their values cannot be subtracted directly from the thermodynamic sky maps."
                : fits[model] +
                  " Uncertainty is the square root of the marginalized variance within this model. Slate gaps exclude flagged fits."}
          </p>
          <a
            href={
              "https://lambda.gsfc.nasa.gov/product/wmap/dr5/" +
              docs[mode] +
              ".html"
            }
            target="_blank"
            rel="noreferrer"
          >
            NASA LAMBDA · WMAP nine-year release ↗
          </a>
        </>
      )}
    </div>
  );
}
