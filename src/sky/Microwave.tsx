import { useEffect, useRef, useState } from "react";
import { renderSky, skyAt } from "./healpix";
import provenance from "../../reports/wmap.json";
import "./sky.css";
export function Microwave({
  close,
  fromHorizon,
}: {
  close: () => void;
  fromHorizon?: boolean;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [values, set] = useState<Float32Array>(),
    [error, fail] = useState(false),
    [offset, turn] = useState(0),
    [range, scale] = useState(250),
    [xy, select] = useState([0.5, 0.5]);
  useEffect(() => {
    const ctrl = new AbortController();
    Promise.resolve()
      .then(() => fetch("/cache/wmap.bin", { signal: ctrl.signal }))
      .then((r) => r.arrayBuffer())
      .then(async (bytes) => {
        if (bytes.byteLength !== provenance.pixels * 4)
          throw Error("Wrong size");
        const hash = Array.from(
          new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
          (b) => b.toString(16).padStart(2, "0"),
        ).join("");
        if (hash !== provenance.derivedSha256) throw Error("Changed data");
        if (!ctrl.signal.aborted) set(new Float32Array(bytes));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, []);
  useEffect(() => {
    if (ref.current && values)
      renderSky(ref.current.getContext("2d")!, values, offset, range);
  }, [values, offset, range]);
  const point = skyAt(xy[0], xy[1], offset);
  const temp = point && values ? values[point.index] * 1000 : NaN;
  return (
    <div className="microwave">
      <div className="skyhead">
        <div>
          <small>THE OBSERVATORY / MICROWAVE SKY</small>
          <h1>The oldest light we can see</h1>
        </div>
        <button autoFocus onClick={close}>
          ← {fromHorizon ? "Observable universe" : "Cosmic atlas"}
        </button>
      </div>
      <p>
        About 380,000 years after the Big Bang, light began to travel freely. We
        see that epoch in every direction. The ellipse unfolds our whole sky
        onto a flat map.
      </p>
      {error ? (
        <p role="alert">
          WMAP data missing or damaged. Run npm run data:sky and reopen this
          view.
        </p>
      ) : !values ? (
        <p>Reading 3,145,728 local sky pixels…</p>
      ) : (
        <div className="skyMap">
          <canvas
            ref={ref}
            width={1536}
            height={768}
            aria-label="Galactic Mollweide map. Select a pixel or use arrow keys."
            tabIndex={0}
            onKeyDown={(e) => {
              const delta: Record<string, number[]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              };
              const d = delta[e.key];
              if (d) {
                e.preventDefault();
                const next = [xy[0] + d[0] / 256, xy[1] + d[1] / 128];
                if (skyAt(next[0], next[1], offset)) select(next);
              }
            }}
            onPointerDown={(e) => {
              const r = e.currentTarget.getBoundingClientRect(),
                x = (e.clientX - r.left) / r.width,
                y = (e.clientY - r.top) / r.height;
              if (skyAt(x, y, offset)) select([x, y]);
            }}
          />
          <span style={{ left: xy[0] * 100 + "%", top: xy[1] * 100 + "%" }} />
        </div>
      )}
      <div className="skyread" aria-live="polite">
        {point && values && (
          <>
            Galactic ℓ {point.lon.toFixed(2)}° · b {point.lat.toFixed(2)}°
            &nbsp; / &nbsp; HEALPix {point.index} &nbsp; / &nbsp; ΔT{" "}
            {Number.isFinite(temp) ? temp.toFixed(2) + " µK" : "unavailable"}
          </>
        )}
      </div>
      <div className="skycontrols">
        <label>
          Central longitude{" "}
          <input
            type="range"
            min="0"
            max="360"
            value={offset}
            onChange={(e) => turn(+e.target.value)}
          />
          {offset}°
        </label>
        <span>−{range} µK</span>
        <div className="skygradient" />
        <span>+{range} µK</span>
        <label>
          Contrast
          <select value={range} onChange={(e) => scale(+e.target.value)}>
            {[100, 250, 500].map((r) => (
              <option key={r} value={r}>
                ±{r} µK
              </option>
            ))}
          </select>
        </label>
      </div>
      <p>
        Blue and red encode cooler and warmer fluctuations. Contrast clips the
        display only. This five-band reconstruction reduces Galactic
        foregrounds. NASA cautions that features below about 10° have uncertain
        bias corrections.
      </p>
      <p>
        <a href={provenance.documentation} target="_blank" rel="noreferrer">
          NASA LAMBDA · WMAP Science Team · nine-year ILC DR5 ↗
        </a>{" "}
        · Galactic north up · Longitude increases left ·{" "}
        <a href={provenance.url}>Original FITS</a>
      </p>
    </div>
  );
}
