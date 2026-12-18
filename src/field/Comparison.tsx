import registration from "../../reports/registration.json";
import { useEffect, useId, useState } from "react";
import hubble from "../../reports/hudf.json";
import { read } from "./resource";
import release from "../../reports/nircam.json";
type Brightness = Record<string, (number | null)[]>;
type Instrument = "Hubble" | "Webb" | "Compare";
export function useComparison(initial: Instrument) {
  const [mode, view] = useState<Instrument>(initial);
  const [split, divide] = useState(45);
  const [brightness, set] = useState<Brightness>();
  const [failed, fail] = useState(false);
  const [dx, dy] = registration.hubbleToWebbPixels;
  const [registered, align] = useState(true);
  // Leave the selected instrument's target and native image grid fixed.
  const shiftHst =
    registered && initial === "Webb" ? `translate(${dx} ${dy})` : undefined;
  const shiftWebb =
    registered && initial === "Hubble" ? `translate(${-dx} ${-dy})` : undefined;
  const clip = useId().replace(/[^a-z0-9]/gi, "");
  useEffect(() => {
    if (mode === "Hubble" || brightness) return;
    const ctrl = new AbortController();
    fail(false);
    Promise.all([
      read(release.brightness, "json", ctrl.signal),
      read(release.image, "jpg", ctrl.signal),
      read(release.missing, "png", ctrl.signal),
    ])
      .then(([b]) => {
        if (!ctrl.signal.aborted) set(JSON.parse(new TextDecoder().decode(b)));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, [mode, brightness]);
  const active = brightness ? mode : "Hubble";
  const controls = (
    <div className="compareModes">
      {(["Hubble", "Webb", "Compare"] as const).map((t) => (
        <button key={t} aria-pressed={mode === t} onClick={() => view(t)}>
          {t}
        </button>
      ))}
      {mode === "Compare" && (
        <label>
          Split
          <input
            type="range"
            min={0}
            max={100}
            value={split}
            aria-label="Image split"
            onChange={(e) => divide(+e.target.value)}
          />
        </label>
      )}
      {mode !== initial && (
        <label>
          <input
            type="checkbox"
            checked={registered}
            onChange={() => align(!registered)}
          />
          Align peaks
        </label>
      )}
      {mode !== "Hubble" && !brightness && (
        <span role="status">
          {failed
            ? "Webb image unavailable · showing Hubble"
            : "Checking Webb image…"}
        </span>
      )}
    </div>
  );
  function layers(x: number, y: number, span: number) {
    const cut = x + (span * split) / 100;
    return (
      <>
        {active !== "Webb" && (
          <image
            transform={shiftHst}
            href={"/cache/" + hubble.image + ".jpg"}
            width="5250"
            height="5250"
          />
        )}
        {active !== "Hubble" && (
          <>
            <defs>
              <clipPath id={clip}>
                <rect
                  x={cut}
                  y={y}
                  width={Math.max(0, x + span - cut)}
                  height={span}
                />
              </clipPath>
            </defs>
            <g
              clipPath={active === "Compare" ? "url(#" + clip + ")" : undefined}
            >
              <image
                transform={shiftWebb}
                href={"/cache/" + release.image + ".jpg"}
                width="5250"
                height="5250"
              />
              <image
                transform={shiftWebb}
                href={"/cache/" + release.missing + ".png"}
                width="5250"
                height="5250"
              />
            </g>
            {active === "Compare" && (
              <line
                stroke="#e9f3ff"
                strokeWidth={span / 550}
                x1={cut}
                x2={cut}
                y1={y}
                y2={y + span}
              />
            )}
          </>
        )}
      </>
    );
  }
  function caption(key?: string) {
    const v = key && brightness?.[key];
    return (
      <div className="imageCaption">
        {active !== initial && (
          <p>
            {registered
              ? "Display translation aligns bright peaks · median residual " +
                (registration.medianAfter * 0.06).toFixed(3) +
                "″ on " +
                registration.holdout +
                " withheld pairs."
              : "Header coordinates only · the two grids differ by about 0.26″."}{" "}
            Catalog coordinates stay fixed.{" "}
            <a
              href="https://arxiv.org/abs/2211.08493"
              target="_blank"
              rel="noreferrer"
            >
              Astrometry ↗
            </a>
          </p>
        )}
        {active === "Hubble" ? (
          <p>Hubble ACS · F775W / F606W / F435W</p>
        ) : (
          <>
            <p>
              {active === "Compare"
                ? "Left · Hubble ACS　 /　 Right · Webb NIRCam"
                : "Webb NIRCam"}{" "}
              ·{" "}
              <a
                href="https://archive.stsci.edu/hlsp/jades"
                target="_blank"
                rel="noreferrer"
              >
                JADES DR2
              </a>{" "}
              · F444W / F277W / F150W mapped to RGB. Blue-gray marks incomplete
              three-band data.
            </p>
            {v && (
              <p className="brightness">
                Nearest native pixel ·{" "}
                {["F150W", "F277W", "F444W"]
                  .map(
                    (b, i) =>
                      b + " " + (v[i] === null ? "—" : v[i]!.toPrecision(3)),
                  )
                  .join("　")}{" "}
                MJy/sr
              </p>
            )}
            <p>
              Different filters, resolutions and display stretches affect
              apparent brightness. Pixel values include sky and noise.
            </p>
          </>
        )}
      </div>
    );
  }
  return { layers, controls, caption };
}
