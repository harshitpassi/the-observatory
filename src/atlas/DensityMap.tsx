import { DensityComparison } from "./DensityComparison";
import { useState, useEffect, useMemo, useRef } from "react";
import {
  basis,
  measure,
  mid,
  side,
  type Slice,
  type DensityGrid,
} from "./densityGrid";
import { bootes, eridanus, footprintGap, modelDistance } from "./namedVoids";
import { profile, type Tracers } from "./voidProfile";
import { sectionRadius, type VoidRow, type Voids, type Method } from "./voids";
import "./density.css";
const colors = [
  [10, 22, 55],
  [36, 89, 154],
  [92, 166, 185],
  [220, 221, 189],
  [250, 162, 85],
  [213, 71, 42],
  [255, 236, 174],
];
function paint(canvas: HTMLCanvasElement, g: DensityGrid, mode: string) {
  const ctx = canvas.getContext("2d")!,
    img = ctx.createImageData(side, side);
  for (let i = 0; i < side * side; i++) {
    const m = measure(g, i, mode === "random"),
      v = mode === "support" ? m.support : mode === "raw" ? m.raw : m.corrected;
    const t =
        mode === "support"
          ? m.support * 3
          : Math.min(6, 3 * Math.log2(1 + (v ?? 0))),
      j = Math.min(5, Math.floor(t));
    const color = !m.inside
      ? [4, 8, 15]
      : v === null
        ? [59, 58, 69]
        : colors[j].map((c, k) => c + (colors[j + 1][k] - c) * (t - j));
    img.data.set([...color, 255], i * 4);
  }
  ctx.putImageData(img, 0, 0);
}
type Target = Pick<VoidRow, "x" | "y" | "z" | "re">;
type Props = {
  data: Voids;
  catalog: Tracers;
  row: VoidRow;
  method: Method;
  initial: string;
  back: () => void;
  visit: (m: Method, v: VoidRow) => void;
};
const methods: Method[] = ["VoidFinder", "VIDE", "REVOLVER"];
function distance(p: Target, q: Target) {
  return Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
}
function Gap({ data }: { data: Voids }) {
  const [redshift, setZ] = useState(22),
    [radius, setRadius] = useState(eridanus.re);
  const max = data.bounds[1],
    d = modelDistance(redshift / 100),
    front = d - radius;
  const separation = useMemo(() => footprintGap(data.mask, eridanus), [data]);
  const extent = (Math.asin(radius / d) * 180) / Math.PI;
  return (
    <div className="surveyGap">
      <small>ERIDANUS　 /　 SDSS DR7 COVERAGE</small>
      <h2>Beyond the survey</h2>
      <p>
        Explore the published redshift and radius uncertainties separately. The
        endpoints illustrate sensitivity and do not define a joint confidence
        region.
      </p>
      <svg
        viewBox="0 0 1050 250"
        role="img"
        aria-label="Radial ranges of the SDSS DR7 tracer sample and the Eridanus model"
      >
        <text x="25" y="30">
          SDSS tracer range
        </text>
        <text x={25 + max} y="30" textAnchor="end">
          {max.toFixed(1)}
        </text>
        <rect x={25} y="43" width={max} height="30" rx="3" fill="#467e9d" />
        <path
          d={"M" + (25 + max) + " 73V183"}
          stroke="#79b8d3"
          strokeDasharray="4 4"
        />
        <rect
          x={25 + front}
          y="110"
          width={radius * 2}
          height="30"
          rx="3"
          fill="#c28854"
        />
        <text x={25 + d} y="98" textAnchor="middle">
          Eridanus model
        </text>
        {[front, d, d + radius].map((n) => (
          <text key={n} x={25 + n} textAnchor="middle" y="164">
            {n.toFixed(1)}
          </text>
        ))}
        <path d="M25 185H1025" stroke="#607890" />
        {[0, 200, 400, 600, 800, 1000].map((n) => (
          <text key={n} x={25 + n} textAnchor="middle" y="210">
            {n}
          </text>
        ))}
        <text x="525" y="242" textAnchor="middle">
          Comoving distance · h⁻¹ Mpc
        </text>
      </svg>
      <label>
        Redshift {(redshift / 100).toFixed(2)}
        <input
          aria-label="Eridanus redshift"
          type="range"
          min="19"
          max="25"
          value={redshift}
          onChange={(e) => setZ(+e.target.value)}
        />
      </label>
      <label>
        Radius {radius} h⁻¹ Mpc
        <input
          aria-label="Eridanus radius"
          type="range"
          min="170"
          max="270"
          value={radius}
          onChange={(e) => setRadius(+e.target.value)}
        />
      </label>
      <div className="mapRead">
        <output>
          {front >= max ? "Radial gap" : "Radial overlap"} ·{" "}
          {Math.abs(front - max).toFixed(1)} h⁻¹ Mpc
        </output>
        <p>
          Even where the distance ranges overlap, the sky directions do not. The
          survey mask is at least{" "}
          {(Math.floor(separation * 10) / 10).toFixed(1)}° from the Cold Spot
          direction. This model reaches {extent.toFixed(1)}° from that
          direction.
        </p>
      </div>
      <p>
        This sample cannot determine the galaxy density in the proposed sphere.
        The microwave temperature anomaly alone cannot establish its cause.
      </p>
      <div className="mapTabs">
        <button
          onClick={() => {
            setZ(22);
            setRadius(220);
          }}
        >
          Published center and radius
        </button>
        <a href={eridanus.url} target="_blank" rel="noreferrer">
          Szapudi et al. · model and uncertainty ↗
        </a>
      </div>
    </div>
  );
}
export function DensityMap({
  data,
  catalog,
  row,
  method,
  initial,
  back,
  visit,
}: Props) {
  const [compare, show] = useState(false);
  const [target, setTarget] = useState(initial);
  const ref = useRef<HTMLCanvasElement>(null),
    worker = useRef<Worker | null>(null),
    seq = useRef(0);
  const [mode, change] = useState("corrected"),
    [angle, rotate] = useState(0),
    [offset, move] = useState(0),
    [depth, resize] = useState(30),
    [sigma, smooth] = useState(8),
    [cell, zoom] = useState(1.25),
    [cursor, pick] = useState([mid, mid]),
    [failed, fail] = useState(false);
  const [loaded, set] = useState<{ slice: Slice; result: DensityGrid }>();
  const center = target === "catalog" ? row : bootes;
  const s = useMemo(
    () => ({ angle, offset, depth, sigma, cell, center }),
    [angle, offset, depth, sigma, cell, center],
  );
  const g = loaded?.slice === s ? loaded.result : undefined;
  const bins = useMemo(
    () => profile(data, center, catalog.rows),
    [center, data, catalog],
  );
  const nearby = useMemo(
    () =>
      methods.map((m) =>
        data[m].reduce((a, b) =>
          distance(center, a) < distance(center, b) ? a : b,
        ),
      ),
    [center, data],
  );
  useEffect(() => {
    const w = new Worker(new URL("./density.worker.ts", import.meta.url), {
      type: "module",
    });
    worker.current = w;
    w.onerror = () => fail(true);
    const points = new Float64Array(
      catalog.rows.reduce((n, r) => n + r[10], 0) * 3,
    );
    let i = 0;
    for (const r of catalog.rows)
      if (r[10]) {
        points[i++] = r[7];
        points[i++] = r[8];
        points[i++] = r[9];
      }
    w.postMessage({ mask: { mask: data.mask, bounds: data.bounds }, points }, [
      points.buffer,
    ]);
    return () => w.terminate();
  }, [catalog, data]);
  useEffect(() => {
    if (target === "Eridanus") return;
    const id = ++seq.current,
      w = worker.current!;
    w.onmessage = (e) => {
      if (e.data.id === id) set({ slice: s, result: e.data.result });
    };
    const timer = setTimeout(() => w.postMessage({ id, slice: s }), 90);
    return () => {
      clearTimeout(timer);
      w.onmessage = null;
    };
  }, [s, catalog, data, target]);
  useEffect(() => {
    if (g && ref.current) paint(ref.current, g, mode);
  }, [g, mode, target, compare]);
  const [i, j] = cursor;
  const m = g ? measure(g, i + j * side, mode === "random") : null;
  const p = basis(s).world((i - mid) * cell, (j - mid) * cell, 0);
  const radius = sectionRadius(center.re, offset) / cell;
  const within = bins.slice(0, 4),
    count = within.reduce((a, b) => a + b.count, 0),
    expected = within.reduce((a, b) => a + b.expected, 0);
  const name = method + (method === "VoidFinder" ? " #" : " row ") + row.id;
  return (
    <div className="densityMap">
      <div className="mapTabs">
        <button onClick={back}>← Catalog slices</button>
        {[
          ["catalog", name],
          ["Boötes Void", "Boötes Void"],
          ["Eridanus", "Eridanus"],
        ].map(([id, label]) => (
          <button
            key={id}
            aria-pressed={target === id}
            onClick={() => {
              setTarget(id);
              show(false);
              move(0);
              pick([mid, mid]);
            }}
          >
            {label}
          </button>
        ))}
        {target === "Boötes Void" && (
          <button aria-pressed={compare} onClick={() => show(!compare)}>
            {compare ? "Return to density map" : "Compare radial profiles"}
          </button>
        )}
      </div>
      {target === "Eridanus" ? (
        <Gap data={data} />
      ) : (
        <div className="mapCols">
          <div>
            {compare ? (
              <DensityComparison
                nearby={nearby}
                bins={bins}
                catalog={catalog}
                data={data}
              />
            ) : (
              <>
                <div className="densityImage" aria-busy={!g}>
                  <canvas
                    ref={ref}
                    width={side}
                    height={side}
                    aria-label="Galaxy density map"
                    tabIndex={0}
                    onPointerDown={(e) => {
                      const r = e.currentTarget.getBoundingClientRect();
                      pick(
                        [
                          (e.clientX - r.left) / r.width,
                          (e.clientY - r.top) / r.height,
                        ].map((v) =>
                          Math.max(0, Math.min(side - 1, Math.floor(v * side))),
                        ),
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
                        pick(
                          cursor.map((v, k) =>
                            Math.max(0, Math.min(side - 1, v + d[k])),
                          ),
                        );
                      }
                    }}
                  />
                  {g ? (
                    <svg viewBox="0 0 241 241" aria-hidden="true">
                      {radius > 0 && (
                        <circle
                          cx="120.5"
                          cy="120.5"
                          r={radius}
                          fill="none"
                          stroke="#fff"
                          strokeDasharray="2 2"
                          strokeWidth=".65"
                        />
                      )}
                      <circle
                        cx={i + 0.5}
                        cy={j + 0.5}
                        r="2.4"
                        fill="none"
                        stroke="#fff"
                        strokeWidth=".6"
                      />
                      <path
                        d={"M8 231h" + 50 / cell}
                        stroke="white"
                        strokeWidth=".9"
                      />
                      <text x="8" y="227" fill="white" fontSize="5">
                        50 h⁻¹ Mpc
                      </text>
                    </svg>
                  ) : (
                    <p role="status">
                      {failed
                        ? "Map calculation failed. Reopen the map."
                        : "Calculating survey coverage…"}
                    </p>
                  )}
                </div>
                <div
                  className={
                    "densityScale " + (mode === "support" ? "support" : "")
                  }
                />
                <div className="densityTicks">
                  {(mode === "support"
                    ? ["0%", "50%", "100%"]
                    : ["0", "0.41", "1 · mean", "1.83", "≥ 3"]
                  ).map((n) => (
                    <span key={n}>{n}</span>
                  ))}
                </div>
                <p>
                  Black · outside the central plane’s survey mask. Gray · less
                  than half the smoothing window is covered. The dashed circle
                  cuts through the reference sphere.
                </p>
              </>
            )}
          </div>
          <div>
            <small>SDSS DR7　 /　 REDSHIFT SPACE</small>
            <h2>{target === "catalog" ? name : "Boötes Void"}</h2>
            {!compare && (
              <>
                {" "}
                <div className="mapTabs">
                  {[
                    ["corrected", "Corrected"],
                    ["raw", "Uncorrected"],
                    ["support", "Coverage"],
                    ["random", "Random control"],
                  ].map(([id, label]) => (
                    <button
                      key={id}
                      aria-pressed={mode === id}
                      onClick={() => change(id)}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                <div className="mapRead">
                  <output>
                    {!m
                      ? "Computing…"
                      : !m.inside
                        ? "Outside survey · density unknown"
                        : mode === "support"
                          ? (100 * m.support).toFixed(1) + "% of kernel covered"
                          : mode !== "raw" && m.corrected === null
                            ? "Insufficient coverage"
                            : (mode === "raw" ? m.raw : m.corrected!).toFixed(
                                2,
                              ) + " × survey mean"}
                  </output>
                  <p>
                    XYZ {p.x.toFixed(1)}, {p.y.toFixed(1)}, {p.z.toFixed(1)} h⁻¹
                    Mpc{" "}
                    {m &&
                      " · " +
                        (100 * m.support).toFixed(1) +
                        "% weighted coverage"}
                  </p>
                </div>
                <label>
                  Tilt {angle}°
                  <input
                    aria-label="Density tilt"
                    type="range"
                    min="-90"
                    max="90"
                    value={angle}
                    onChange={(e) => rotate(+e.target.value)}
                  />
                </label>
                <label>
                  Offset {offset} h⁻¹ Mpc
                  <input
                    aria-label="Density offset"
                    type="range"
                    min="-200"
                    max="200"
                    value={offset}
                    onChange={(e) => move(+e.target.value)}
                  />
                </label>
                <div className="mapTabs">
                  <label>
                    Depth
                    <select
                      value={depth}
                      onChange={(e) => resize(+e.target.value)}
                    >
                      {[10, 30, 60, 100].map((n) => (
                        <option key={n} value={n}>
                          {n} h⁻¹ Mpc
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Smoothing σ
                    <select
                      value={sigma}
                      onChange={(e) => smooth(+e.target.value)}
                    >
                      {[4, 8, 16].map((n) => (
                        <option key={n} value={n}>
                          {n} h⁻¹ Mpc
                        </option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Cell
                    <select
                      value={cell}
                      onChange={(e) => zoom(+e.target.value)}
                    >
                      {[1.25, 2.5, 5].map((n) => (
                        <option key={n} value={n}>
                          {n} h⁻¹ Mpc
                        </option>
                      ))}
                    </select>
                  </label>
                  <button
                    onClick={() => {
                      move(0);
                      rotate(0);
                      pick([mid, mid]);
                    }}
                  >
                    Recenter
                  </button>
                </div>
                <p>
                  {g && (
                    <>
                      {(mode === "random"
                        ? g.control
                        : g.observed
                      ).total.toLocaleString("en-US")}{" "}
                      {mode === "random" ? "simulated points" : "galaxies"} in
                      frame.{" "}
                    </>
                  )}
                  Larger smoothing widths blend nearby peaks and soften
                  deficits. Click a cell or use the arrow keys. Left points
                  toward +Y. At zero tilt, up points toward −X.
                </p>
                <details>
                  <summary>How the map is measured</summary>
                  <p>
                    The Gaussian kernel averages projected counts over the slab.
                    Uncorrected values divide by the expected count in the full
                    slab. Corrected values divide again by the weighted fraction
                    inside the mask. Coverage samples the line of sight every 2
                    h⁻¹ Mpc. The random control uses equally many simulated
                    galaxies at uniform volume density through the same mask.
                    All views use the same color scale except coverage.
                  </p>
                </details>
              </>
            )}
            <h3>Inside the reference sphere</h3>
            <p className="sphereRead">
              {count.toLocaleString("en-US")} galaxies · {expected.toFixed(1)}{" "}
              expected in covered volume · radius {center.re.toFixed(2)} h⁻¹ Mpc
            </p>
            <p>
              {target === "catalog"
                ? "This equal-volume sphere is a reference for the count. The catalog boundary may be irregular."
                : "The 1987 fit uses a B1950 direction converted to ICRS and a recession velocity of 15,500 km/s. The sample includes luminous galaxies only."}{" "}
              The spherical count stays fixed as the slab moves.
            </p>
            {target !== "catalog" && (
              <a href={bootes.url} rel="noreferrer" target="_blank">
                Kirshner et al. · historical fit ↗
              </a>
            )}
            <h3>Nearest published centers</h3>
            {nearby.map((v, k) => (
              <button
                className="densityLink"
                key={k}
                onClick={() => visit(methods[k], v)}
              >
                {methods[k]} {k === 0 ? "#" : "row "}
                {v.id} · {distance(center, v).toFixed(1)} h⁻¹ Mpc away ↗
              </button>
            ))}
            <p>
              Proximity alone does not establish that two fits describe the same
              structure.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}
