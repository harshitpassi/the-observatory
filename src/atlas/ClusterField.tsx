import { useEffect, useMemo, useRef, useState } from "react";
import {
  fieldGrid,
  fieldSize as size,
  projectCenter,
  sampleGrid,
  skyCoords,
} from "./fieldGrid";
import type { Association } from "./clusters";
import { renderSky, patchAt } from "../sky/healpix";
import sz from "../../reports/sz.json";
import rass from "../../reports/rass.json";

type Grid = ReturnType<typeof fieldGrid>;
function usePlanes(grid: Grid, keys: string[]) {
  const [loaded, set] = useState<{ grid: Grid; planes?: Float32Array[] }>();
  useEffect(() => {
    const c = new AbortController();
    sampleGrid(grid, keys, c.signal)
      .then((planes) => {
        if (!c.signal.aborted) set({ grid, planes });
      })
      .catch(() => {
        if (!c.signal.aborted) set({ grid });
      });
    return () => c.abort();
  }, [grid, keys]);
  return loaded?.grid === grid ? (loaded.planes ?? null) : undefined;
}
const scaling = [
  (v: number) => Math.log1p(v * 5000) / Math.log1p(5000 * 0.04),
  (v: number) => Math.log1p(v / 100) / Math.log1p(25),
  (v: number) => 0.5 + (0.5 * Math.asinh(v / 3)) / Math.asinh(50 / 3),
];
function FieldCanvas({
  label,
  values,
  kind,
  cursor,
  move,
  markers,
}: {
  label: string;
  values: Float32Array | null | undefined;
  kind: number;
  cursor: number[];
  move: (v: number[]) => void;
  markers: number[][];
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    if (values && ref.current)
      renderSky(
        ref.current.getContext("2d")!,
        values,
        0,
        1,
        kind === 2 ? 1e6 : 1,
        false,
        true,
        0,
        scaling[kind],
        kind !== 2,
      );
  }, [values, kind]);
  const value = values?.[cursor[0] + size * cursor[1]];
  return (
    <div className="clusterImage">
      <h3>{label}</h3>
      <div className="fieldFrame">
        {values ? (
          <>
            <canvas
              width={size}
              height={size}
              aria-label={label}
              tabIndex={0}
              ref={ref}
              onPointerDown={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                move(
                  [
                    Math.floor(((e.clientX - r.left) * size) / r.width),
                    Math.floor(((e.clientY - r.top) * size) / r.height),
                  ].map((v) => Math.min(size - 1, Math.max(0, v))),
                );
              }}
              onKeyDown={(e) => {
                const d = (
                  {
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                  } as Record<string, number[]>
                )[e.key];
                if (d) {
                  e.preventDefault();
                  move(
                    cursor.map((v, i) =>
                      Math.max(0, Math.min(size - 1, v + d[i])),
                    ),
                  );
                }
              }}
            />
            {markers.map(
              ([x, y], i) =>
                Number.isFinite(x) && (
                  <i
                    key={i}
                    className={i ? "szPin" : "xPin"}
                    style={{ left: 100 * x + "%", top: 100 * y + "%" }}
                  />
                ),
            )}
            <i
              className="fieldPick"
              style={{
                left: ((cursor[0] + 0.5) * 100) / size + "%",
                top: ((cursor[1] + 0.5) * 100) / size + "%",
              }}
            />
          </>
        ) : values === null ? (
          <p role="alert">
            Missing or damaged tile. Run npm run data:cluster-maps.
          </p>
        ) : (
          <p role="status">Reading survey…</p>
        )}
      </div>
      <div className="clusterLegend">
        {["0", "0", "−50"][kind]}
        <span className={"skygradient" + (kind === 2 ? "" : " emission")} />
        {["0.04", "2,500", "+50"][kind]}
      </div>
      <output>
        {value === undefined
          ? ""
          : Number.isFinite(value)
            ? [
                value.toPrecision(4) + " counts/s",
                value.toFixed(1) + " s",
                (value * 1e6).toFixed(3) + " × 10⁻⁶ y",
              ][kind]
            : "Masked or no exposure"}
      </output>
    </div>
  );
}
export function ClusterField({ row }: { row: Association }) {
  const [width, zoom] = useState(3),
    [method, choose] = useState(0),
    [exposure, show] = useState(false),
    [cursor, move] = useState([180, 180]),
    [pins, mark] = useState(true);
  const center = useMemo(() => skyCoords((row.x ?? row.p)!), [row]);
  const grid = useMemo(() => fieldGrid(center, width), [center, width]);
  const left = usePlanes(grid, rass.tiles),
    right = usePlanes(grid, sz.tiles);
  const markers = pins
    ? [row.x, row.p].map((r) =>
        r ? projectCenter(center, r, width) : [NaN, NaN],
      )
    : [];
  const point = patchAt(
    center.lon,
    center.lat,
    (cursor[0] + 0.5) / size,
    (cursor[1] + 0.5) / size,
    width / 2,
  );
  return (
    <div className="clusterField">
      <div className="clusterActions">
        <label>
          Field width{" "}
          <select
            value={width}
            onChange={(e) => {
              zoom(+e.target.value);
              move([180, 180]);
            }}
          >
            {[1, 3, 6, 10].map((w) => (
              <option key={w} value={w}>
                {w}°
              </option>
            ))}
          </select>
        </label>
        <button aria-pressed={exposure} onClick={() => show(!exposure)}>
          Exposure
        </button>
        <button aria-pressed={pins} onClick={() => mark(!pins)}>
          Centers
        </button>
        <button onClick={() => move([180, 180])}>Recenter cursor</button>
      </div>
      <div className="fieldPair">
        <FieldCanvas
          label={exposure ? "ROSAT · exposure" : "ROSAT · 0.1–2.4 keV"}
          values={left ? left[+exposure] : left}
          kind={+exposure}
          cursor={cursor}
          move={move}
          markers={markers}
        />
        <FieldCanvas
          label={"Planck · " + (method ? "NILC" : "MILCA")}
          values={right ? right[method] : right}
          kind={2}
          cursor={cursor}
          move={move}
          markers={markers}
        />
      </div>
      <div className="clusterKey">
        <span>
          ℓ {point.lon.toFixed(3)}° · b {point.lat.toFixed(3)}°
        </span>
        <span>HEALPix {point.index}</span>
        {["MILCA", "NILC"].map((s, i) => (
          <button key={s} aria-pressed={method === i} onClick={() => choose(i)}>
            {s}
          </button>
        ))}
      </div>
      <p>
        Click either map to sample both.{" "}
        {row.x ? "Cyan circle · X-ray center. " : ""}
        {row.p ? "Gold square · SZ center. " : ""}Galactic north up at center.
        Dark gaps mark excluded samples.
      </p>
      <p>
        ROSAT shows the published X-ray count rate before pixel-area correction.
        Planck estimates the dimensionless Compton y from scattering by hot
        electrons. The two reconstructions use the same mission data. The beams
        differ (about 1.8′ and 10′). Map colors clip at the legend limits.
      </p>
      <a
        href="https://cade.irap.omp.eu/doku.php?id=rass"
        target="_blank"
        rel="noreferrer"
      >
        ROSAT · D. Paradis / IRAP-CADE ↗
      </a>
      　
      <a
        href="https://irsa.ipac.caltech.edu/data/Planck/release_2/all-sky-maps/ysz_index.html"
        target="_blank"
        rel="noreferrer"
      >
        Planck y maps ↗
      </a>
    </div>
  );
}
