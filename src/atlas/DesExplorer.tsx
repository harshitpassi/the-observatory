import { useMemo, useEffect, useState, useRef } from "react";
import { read as resource } from "../field/resource";
import { read } from "../sky/planck";
import { renderSky } from "../sky/healpix";
import {
  fieldDensities,
  microwaveIndices,
  compareSurvey,
  radii,
  side,
  bands,
  bounds,
  toMap,
  fromMap,
  mapSample,
  radiusOnMap,
  edge,
  type Survey,
  type Galaxy,
} from "./desProfile";
import info from "../../reports/des.json";
import paired from "../../reports/matched.json";
import "./des.css";
const layers = ["Galaxy density", "DES coverage", "Planck", "WMAP"];
const fmt = (v: number, digits = 2) =>
  v.toLocaleString("en-US", {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  });
const temp = (v: number) => (Number.isFinite(v) ? fmt(v, 1) + " µK" : "Masked");
type Props = {
  visit: (g: Galaxy, bin: number) => void;
  close: () => void;
  microwave: () => void;
};
export function DesExplorer({ close, microwave, visit }: Props) {
  const [data, store] = useState<Survey>(),
    [maps, setMaps] = useState<Float32Array[]>(),
    [error, fail] = useState(false),
    [mapError, failMaps] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    resource(info.sha256, "json", ctrl.signal)
      .then((raw) => {
        if (!ctrl.signal.aborted)
          store(JSON.parse(new TextDecoder().decode(raw)));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    Promise.all(
      [paired.maps.planck, paired.maps.wmap].map((key) =>
        read(key, paired.stats.total, ctrl.signal),
      ),
    )
      .then((m) => {
        if (!ctrl.signal.aborted) setMaps(m);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) failMaps(true);
      });
    return () => ctrl.abort();
  }, []);
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Dark Energy Survey"
      className="des"
    >
      <header>
        <div>
          <small>ERIDANUS　 /　 DARK ENERGY SURVEY　 /　 YEAR 3</small>
          <h1>Galaxies toward the Cold Spot</h1>
        </div>
        <div className="desActions">
          <button onClick={microwave}>CMB apertures ↗</button>
          <button autoFocus onClick={close}>
            ← Cosmic atlas
          </button>
        </div>
      </header>
      {mapError && (
        <p role="alert">
          Microwave maps unavailable. Run npm run data:matched.
        </p>
      )}
      {error ? (
        <p role="alert">
          Galaxy data missing or damaged. Run npm run data:des.
        </p>
      ) : data ? (
        <Sightline visit={visit} s={data} maps={maps} />
      ) : (
        <p role="status">Checking survey data…</p>
      )}
    </div>
  );
}
function Sightline({
  s,
  maps,
  visit,
}: {
  visit: Props["visit"];
  s: Survey;
  maps?: Float32Array[];
}) {
  const [aperture, resize] = useState(1),
    [local, restrict] = useState(false),
    [weighted, weight] = useState(true),
    [bin, select] = useState(0),
    [mode, change] = useState(0),
    [cursor, aim] = useState([20, 20]),
    [details, inspect] = useState(false);
  const summary = useMemo(
    () => compareSurvey(s, aperture, local, weighted),
    [s, aperture, local, weighted],
  );
  const b = summary.slices[bin],
    canvas = useRef<HTMLCanvasElement>(null);
  const [x, y] = cursor,
    point = fromMap(x, y),
    cell = Math.floor(y) * side + Math.floor(x);
  const galaxies = useMemo(
    () => s.objects.filter((r) => r[3] > edge(bin) && r[3] <= edge(bin + 1)),
    [s, bin],
  );
  const [id, pick] = useState<number>();
  const chosen = galaxies.find((g) => g[0] === id) ?? galaxies[0];
  const nearest = useMemo(
    () => galaxies.map((g) => ({ g, xy: toMap(g[1], g[2]) })),
    [galaxies],
  );
  const [lookup, query] = useState("");
  const match = lookup.trim() && s.objects.find((o) => o[0] === Number(lookup));
  function locate(g: Galaxy) {
    const k = Array.from({ length: bands }, (_, i) => i).find(
      (i) => g[3] > edge(i) && g[3] <= edge(i + 1),
    );
    if (k === undefined) return;
    pick(g[0]);
    select(k);
    aim(toMap(g[1], g[2]));
    change(0);
    inspect(true);
  }
  const comparisons = fieldDensities(s.fields, bin, weighted);
  const density = b.observed / summary.area;
  const extent =
    Math.max(density, ...comparisons.map((c) => c.density), 0.1) * 1.06;
  const n = details ? 10 : side,
    start = 20 - n / 2;
  const indices = useMemo(() => microwaveIndices(n), [n]);
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    if (mode >= 2 && maps) {
      renderSky(
        ctx,
        Float32Array.from(indices, (k) => maps[mode - 2][k]),
        0,
        120,
        1,
        false,
        true,
      );
    } else {
      const a = Float32Array.from(indices, (_, i) => {
        const j =
          Math.floor(start + (n * (Math.floor(i / 400) + 0.5)) / 400) * side +
          Math.floor(start + (n * ((i % 400) + 0.5)) / 400);
        return mode === 1
          ? s.pixels[j]
          : (mapSample(s, bin, j, weighted, b.mean) ?? NaN);
      });
      renderSky(
        ctx,
        a,
        0,
        1,
        1,
        false,
        true,
        0,
        (v) => v / (mode === 1 ? 1 : 2),
        mode === 1,
      );
    }
    if (details && mode === 0) {
      for (const { g, xy } of nearest) {
        ctx.fillStyle = g === chosen ? "#fff" : "#111929aa";
        ctx.beginPath();
        ctx.arc(
          ((xy[0] - start) * 400) / n,
          ((xy[1] - start) * 400) / n,
          g === chosen ? 3 : 1.3,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
    }
  }, [
    s,
    maps,
    mode,
    bin,
    b,
    weighted,
    n,
    start,
    indices,
    details,
    nearest,
    chosen,
  ]);
  function probe(u: number, v: number) {
    const pos = [u, v].map(
      (p) => start + Math.min(0.99999, Math.max(0, p)) * n,
    );
    if (details && mode === 0) {
      let min = 0.25,
        hit: Galaxy | undefined;
      for (const { g, xy } of nearest) {
        const dist = Math.hypot(pos[0] - xy[0], pos[1] - xy[1]);
        if (dist < min) {
          hit = g;
          min = dist;
        }
      }
      if (hit) {
        locate(hit);
        return;
      }
    }
    aim(pos);
  }
  const deviation = Math.max(
    0.18,
    ...summary.slices.flatMap((r) => [
      Math.abs((r.ratio ?? 1) - 1) + (r.error ?? 0),
      ...(weighted ? r.samples.map((v) => Math.abs(v - 1)) : []),
    ]),
  );
  const halfRange = Math.ceil((deviation + 0.015) * 5) / 5;
  const bottom = Math.max(0, 1 - halfRange),
    top = 1 + halfRange;
  const ticks = [bottom, (bottom + 1) / 2, 1, (top + 1) / 2, top];
  const chartY = (z: number) => 205 - (175 * (z - bottom)) / (top - bottom);
  const ratio = mapSample(s, bin, cell, weighted, b.mean);
  return (
    <div className="desGrid">
      <div>
        <div className="desActions">
          {layers.map((label, i) => (
            <button
              key={label}
              disabled={i >= 2 && !maps}
              aria-pressed={mode === i}
              onClick={() => change(i)}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="desImage">
          <canvas
            width={400}
            height={400}
            ref={canvas}
            tabIndex={0}
            aria-label="Cold Spot equal-area map"
            onPointerDown={(e) => {
              const rect = e.currentTarget.getBoundingClientRect();
              probe(
                (e.clientX - rect.left) / rect.width,
                (e.clientY - rect.top) / rect.height,
              );
            }}
            onKeyDown={(e) => {
              const dir = (
                {
                  ArrowLeft: [-1, 0],
                  ArrowRight: [1, 0],
                  ArrowUp: [0, -1],
                  ArrowDown: [0, 1],
                } as Record<string, number[]>
              )[e.key];
              if (dir) {
                e.preventDefault();
                aim(
                  cursor.map((a, i) =>
                    Math.min(
                      start + n - 0.01,
                      Math.max(start, a + (dir[i] * n) / 40),
                    ),
                  ),
                );
              }
            }}
          />
          <svg viewBox="0 0 400 400" aria-hidden="true">
            <circle
              cx={200}
              cy={200}
              r={(radiusOnMap(radii[aperture]) * 400) / n}
              stroke="#fff"
              fill="none"
              strokeWidth={1.4}
              strokeDasharray="5 4"
            />
            <circle
              cx={((x - start) * 400) / n}
              cy={((y - start) * 400) / n}
              r="5"
              fill="none"
              stroke="white"
              strokeWidth="1.4"
            />
            <text x="12" y="21" fill="white" fontSize="12">
              N ↑　E ←
            </text>
          </svg>
        </div>
        <div className="desKey">
          <span>{["0", "0%", "−120 µK", "−120 µK"][mode]}</span>
          <i className={mode === 1 ? "desSequential" : ""} />
          <span>{["≥ 2 × reference", "100%", "+120 µK", "+120 µK"][mode]}</span>
        </div>
        <div className="desActions">
          <button
            aria-pressed={details}
            onClick={() => {
              inspect(!details);
              aim([20, 20]);
            }}
          >
            {details ? "Show wide field" : "Resolve central 5°"}
          </button>
          <button onClick={() => aim([20, 20])}>Center cursor</button>
        </div>
        <p>
          RA {fmt(point.ra, 3)}° · Dec {fmt(point.dec, 3)}°　ℓ {fmt(point.l, 2)}
          ° · b {fmt(point.b, 2)}°
        </p>
        <p className="desProbe">
          {s.pixels[cell] < 0.5
            ? "DES coverage below 50%"
            : fmt(s.counts[bin][cell], 0) +
              " galaxies · " +
              fmt(ratio!, 2) +
              " × reference"}{" "}
          · {fmt(100 * Math.min(1, s.pixels[cell]), 1)}% effective coverage
        </p>
        {maps && (
          <p>
            Planck {temp(maps[0][point.index])} · WMAP{" "}
            {temp(maps[1][point.index])} · 5° beam
          </p>
        )}
        <p>
          Click or use the arrow keys.{" "}
          {details && aperture > 1
            ? "The counting aperture extends beyond this close-up."
            : "The dashed circle marks the counting aperture."}{" "}
          DES cells cover one square degree. Gray density cells have less than
          half their area surveyed. Microwave maps use their own mask. Alignment
          alone cannot establish a cause.
        </p>
      </div>
      <div>
        <div className="desActions">
          <label>
            Aperture
            <select
              aria-label="DES aperture"
              value={aperture}
              onChange={(e) => resize(+e.target.value)}
            >
              {radii.slice(0, 5).map((r, i) => (
                <option key={r} value={i}>
                  {r}° radius
                </option>
              ))}
            </select>
          </label>
          <label>
            Reference
            <select
              aria-label="DES reference"
              value={+local}
              onChange={(e) => restrict(!!+e.target.value)}
            >
              <option value="0">Rest of DES</option>
              <option value="1">20°–30° ring</option>
            </select>
          </label>
          <label>
            Counts
            <select
              aria-label="DES weighting"
              value={+weighted}
              onChange={(e) => weight(!!+e.target.value)}
            >
              <option value="1">Clustering weights</option>
              <option value="0">Equal weights</option>
            </select>
          </label>
        </div>
        <h2>Galaxy density by photometric redshift</h2>
        <p>
          Each point compares the aperture to the reference area at the same
          estimated redshift. A ratio of 1 means equal surface densities.
        </p>
        <svg
          className="desPlot"
          viewBox="0 0 660 252"
          role="img"
          aria-label="Redshift distribution relative to the comparison sky"
        >
          <rect x={440} y={22} width={200} height={183} fill="#161827" />
          <rect
            x={40 + bin * 20}
            y={22}
            width={20}
            height={183}
            fill="#234451"
          />
          {ticks.map((t) => (
            <g key={t}>
              <path
                d={"M40 " + chartY(t) + "h600"}
                stroke={t === 1 ? "#c3d7d9" : "#344354"}
                strokeDasharray={t === 1 ? "4 3" : "none"}
              />
              <text x="32" y={chartY(t) + 4} textAnchor="end">
                {t.toFixed(1)}
              </text>
            </g>
          ))}
          {summary.slices.map((r, i) => {
            const x = 50 + i * 20;
            return (
              <g key={i}>
                {weighted &&
                  r.samples.map((v, k) => (
                    <circle
                      key={k}
                      cx={x + k * 2 - 3}
                      cy={chartY(v)}
                      r="1.65"
                      fill="#9ea8c3"
                    />
                  ))}
                {r.ratio !== null && r.error !== null && (
                  <>
                    <path
                      stroke="#b8cdda"
                      d={
                        "M" +
                        x +
                        " " +
                        chartY(r.ratio + r.error) +
                        "V" +
                        chartY(Math.max(0, r.ratio - r.error))
                      }
                    />
                    <circle
                      cx={x}
                      cy={chartY(r.ratio)}
                      r={bin === i ? 5 : 3.6}
                      fill={i < 20 ? "#7cead2" : "#ffc384"}
                    />
                  </>
                )}
                <rect
                  x={x - 10}
                  width="20"
                  height="214"
                  fill="transparent"
                  style={{ cursor: "pointer" }}
                  onClick={() => select(i)}
                />
              </g>
            );
          })}
          {[0, 4, 8, 12, 16, 20, 24, 30].map((i) => (
            <text key={i} x={40 + i * 20} y="226" textAnchor="middle">
              {edge(i).toFixed(2)}
            </text>
          ))}
          <text x={40} y={15} fill="#7cead2">
            High density · 0.5 L*
          </text>
          <text x={442} y={15} fill="#ffc384">
            High luminosity · 1.0 L*
          </text>
        </svg>
        <label className="desRange">
          {bounds(bin)}
          <input
            type="range"
            aria-label="DES redshift slice"
            min="0"
            max={bands - 1}
            value={bin}
            onChange={(e) => select(+e.target.value)}
          />
        </label>
        <div className="desStats">
          <div>
            <output>{b.ratio === null ? "—" : fmt(b.ratio, 3)}</output>×
            reference
          </div>
          <div>
            <b>{fmt(b.count, 0)}</b>galaxies
          </div>
          <div>
            <b>{fmt(b.observed, 1)}</b>
            {weighted ? "weighted count" : "count"}
          </div>
          <div>
            <b>{fmt(b.expected, 1)}</b>expected
          </div>
        </div>
        <p>
          {fmt(summary.area, 2)} deg² effective aperture ·{" "}
          {fmt(summary.coverage * 100, 1)}% covered · {fmt(summary.control, 1)}{" "}
          deg² reference
        </p>
        <p>
          Bars show approximate counting noise (±{fmt(b.error ?? 0, 3)} here).{" "}
          {weighted &&
            "Gray points repeat the comparison using four released redshift draws. "}
          Clustering and calibration add uncertainty.
        </p>
        {aperture === 1 && comparisons.length > 0 && (
          <div className="desComparison">
            <h3>Other 5° fields</h3>
            <svg
              viewBox="0 0 600 45"
              className="desPlot"
              role="img"
              aria-label="Comparison field densities"
            >
              <path stroke="#60788e" d="M15 24H585" />
              {comparisons.map((f, i) => (
                <circle
                  key={f.id}
                  fill="#abc7dd"
                  cx={15 + (570 * f.density) / extent}
                  cy={17 + (i % 3) * 7}
                  r="3.6"
                >
                  <title>
                    {fmt(f.ra)}°, {fmt(f.dec)}° · {fmt(f.density)} per deg²
                  </title>
                </circle>
              ))}
              <path
                stroke="#ffd28f"
                strokeWidth={3}
                d={"M" + (15 + (570 * density) / extent) + " 3v39"}
              />
            </svg>
            <p>
              Cold Spot (gold) · {fmt(density)} per deg².{" "}
              {comparisons.filter((f) => f.density < density).length} of{" "}
              {comparisons.length} other fields have lower density.
            </p>
            <details>
              <summary>Compare individual fields</summary>
              <p>
                Disjoint 5° circles on the equatorial HEALPix NSIDE 4 grid, each
                at least 80% covered and over 10° from the Cold Spot. This
                describes field variation. The rank has no significance
                calibration.
              </p>
              <table>
                <thead>
                  <tr>
                    <th>RA</th>
                    <th>Dec</th>
                    <th>Area</th>
                    <th>Galaxies</th>
                    <th>Per deg²</th>
                  </tr>
                </thead>
                <tbody>
                  {comparisons.map((f) => (
                    <tr key={f.id}>
                      <td>{fmt(f.ra)}°</td>
                      <td>{fmt(f.dec)}°</td>
                      <td>{fmt(f.area, 1)} deg²</td>
                      <td>{fmt(f.count[bin], 0)}</td>
                      <td>{fmt(f.density)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </details>
          </div>
        )}
        <details>
          <summary>How to interpret this sample</summary>
          <p>
            DES Y3 redMaGiC selects luminous red galaxies. The minimum
            luminosity rises at z = 0.65. Four draws illustrate redshift
            sensitivity within each selection. They do not form a confidence
            interval. Excluded objects have zero clustering weight. The
            reference excludes the aperture. Count errors propagate summed
            squared weights in the two disjoint regions.
          </p>
          <p>
            These are projected galaxy counts. They do not directly measure
            matter density or establish a single supervoid. The low-redshift
            side below z = 0.15 is absent.
          </p>
        </details>
        <div className="desObject">
          <h3>Inspect a galaxy within 5°</h3>
          <form
            className="desActions"
            onSubmit={(e) => {
              e.preventDefault();
              if (match) locate(match);
            }}
          >
            <select
              aria-label="Central DES galaxy"
              value={chosen?.[0] ?? ""}
              onChange={(e) => {
                const g = galaxies.find((g) => g[0] === +e.target.value);
                if (g) locate(g);
              }}
            >
              {galaxies.map((g) => (
                <option key={g[0]} value={g[0]}>
                  {g[0]} · z {fmt(g[3], 4)}
                </option>
              ))}
            </select>
            <input
              aria-label="Find DES ID"
              value={lookup}
              placeholder="COADD ID"
              onChange={(e) => query(e.target.value)}
            />
            <button disabled={!match}>Locate</button>
          </form>
          {lookup && !match && (
            <p>No matching ID within the central aperture.</p>
          )}
          {chosen && (
            <>
              <p>
                DES {chosen[0]} · RA {fmt(chosen[1], 4)}° · Dec{" "}
                {fmt(chosen[2], 4)}°
              </p>
              <p>
                Photo-z {fmt(chosen[3], 5)} ± {fmt(chosen[4], 5)} · z-band
                magnitude {fmt(chosen[6], 2)} · {fmt(chosen[7], 2)} L*
              </p>
              <p>
                Redshift draws{" "}
                {chosen
                  .slice(8)
                  .map((v) => fmt(v, 4))
                  .join(" · ")}
              </p>
              <button onClick={() => visit(chosen, bin)}>
                View this galaxy in 3D ↗
              </button>
            </>
          )}
        </div>
        <p>
          <a
            href="https://des.ncsa.illinois.edu/releases/y3a2/Y3redmagic"
            target="_blank"
            rel="noreferrer"
          >
            DES Y3 redMaGiC ↗
          </a>
          　
          <a
            href="https://academic.oup.com/mnras/article/510/1/216/6468992"
            target="_blank"
            rel="noreferrer"
          >
            Kovács et al. · context ↗
          </a>
        </p>
      </div>
    </div>
  );
}
