import { useComparison } from "./Comparison";
import { useState, useEffect, useMemo } from "react";
import release from "../../reports/jades.json";

import { epoch } from "../sky/cosmology";
import { PC } from "../atlas/space";
import { read } from "./resource";
import "./jades.css";

export type Sample = [number, number | null, number | null];
export type Target = {
  key: string;
  id: number;
  tier: string;
  match: number | null;
  x: number;
  y: number;
  ra: number;
  dec: number;
  flag: "A" | "B" | "C" | "D" | "E";
  z: number | null;
  date: string;
  seconds: number;
  lines: [string, number, number][];
  samples?: Sample[];
  url?: string;
};
type Trace = (v: { name: string; z: number }) => void;
const confidence = {
  A: "Highly robust · grating emission lines",
  B: "Highly robust · prism emission lines",
  C: "Secure · spectral break or weaker lines",
  D: "Tentative · treat distance as a hypothesis",
  E: "No spectroscopic redshift",
};
const colors = {
  A: "#91f3d7",
  B: "#91f3d7",
  C: "#a9c5ff",
  D: "#ffc083",
  E: "#a29ca9",
};
const title = (v: Target) => v.tier.replace("goods-s-", "") + " · " + v.id;
export function Jades({ trace }: { trace: Trace }) {
  const [data, load] = useState<Target[]>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const controller = new AbortController();
    read(release.catalog, "json", controller.signal)
      .then((b) => {
        if (!controller.signal.aborted)
          load(JSON.parse(new TextDecoder().decode(b)));
      })
      .catch(() => {
        if (!controller.signal.aborted) fail(true);
      });
    return () => controller.abort();
  }, []);
  if (failed)
    return (
      <p role="alert">
        JADES catalog missing or damaged. Run npm run data:jades.
      </p>
    );
  return data ? (
    <Survey data={data} trace={trace} />
  ) : (
    <p>Verifying NIRSpec targets and spectra…</p>
  );
}
function Survey({ data, trace }: { data: Target[]; trace: Trace }) {
  const comparison = useComparison("Webb");
  const [group, filter] = useState("sample"),
    [row, select] = useState(data[0]),
    [zoom, magnify] = useState(20),
    [markers, mark] = useState(true);
  const groups = useMemo(
    () => ({
      sample: data.filter((v) => v.samples),
      all: data,
      robust: data.filter((v) => v.flag === "A" || v.flag === "B"),
      secure: data.filter((v) => v.flag === "C"),
      tentative: data.filter((v) => v.flag === "D"),
      unknown: data.filter((v) => v.flag === "E"),
    }),
    [data],
  );
  const visible = groups[group as keyof typeof groups];
  const related = data.filter(
    (v) => v.key !== row.key && v.match !== null && v.match === row.match,
  );
  const span = 5250 / zoom,
    origin = (n: number) => Math.min(5250 - span, Math.max(0, n - span / 2)),
    x = origin(row.x),
    y = origin(row.y),
    unit = span / 620;
  const model = row.z !== null ? epoch(row.z) : null;
  const go = (v: Target) => {
    if (!visible.includes(v)) filter("all");
    select(v);
  };
  return (
    <div className="fieldColumns jades">
      <div>
        <div className="fieldTools">
          <label>
            Zoom
            <select
              aria-label="Webb zoom"
              value={zoom}
              onChange={(e) => magnify(+e.target.value)}
            >
              {[1, 3, 8, 20, 50, 100].map((v) => (
                <option key={v} value={v}>
                  {v}×
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={markers}
              onChange={() => mark(!markers)}
            />
            Targets
          </label>
          <span>{(span * 0.06).toFixed(2)}″ across</span>
        </div>
        {comparison.controls}
        <svg
          className="fieldImage"
          role="img"
          aria-label="JADES spectroscopic target positions on the XDF grid"
          viewBox={[x, y, span, span].join(" ")}
          onClick={(e) => {
            const b = e.currentTarget.getBoundingClientRect(),
              px = x + ((e.clientX - b.left) / b.width) * span,
              py = y + ((e.clientY - b.top) / b.height) * span;
            let best = ((span * 13) / b.width) ** 2,
              found;
            for (const v of visible) {
              const d = (v.x - px) ** 2 + (v.y - py) ** 2;
              if (d < best) {
                best = d;
                found = v;
              }
            }
            if (found) go(found);
          }}
        >
          {comparison.layers(x, y, span)}
          {markers &&
            visible
              .filter(
                (v) =>
                  v.x >= x &&
                  v.y >= y &&
                  v.x <= x + span &&
                  v.y <= y + span &&
                  v.key !== row.key,
              )
              .map((v) => (
                <circle
                  key={v.key}
                  cx={v.x}
                  cy={v.y}
                  r={unit * (zoom === 1 ? 2 : 5)}
                  fill="none"
                  stroke={colors[v.flag]}
                  strokeWidth={unit}
                  opacity=".8"
                />
              ))}
          <circle
            cx={row.x}
            cy={row.y}
            r={unit * 15}
            stroke="#fff"
            fill="none"
            strokeWidth={unit * 1.5}
          />
          <path
            d={`M${row.x - unit * 26} ${row.y}h${unit * 10}m${unit * 32} 0h${unit * 10}`}
            stroke="#fff"
            strokeWidth={unit * 1.5}
          />
          <text
            x={row.x + unit * 18}
            y={row.y - unit * 16}
            fill="white"
            stroke="#000"
            strokeWidth={unit * 3}
            paintOrder="stroke"
            fontSize={unit * 14}
          >
            #{row.id}
          </text>
        </svg>
        {comparison.caption(row.key)}
        <p>
          North up · East left ·{" "}
          <span style={{ color: colors.A }}>A/B highly robust</span> ·{" "}
          <span style={{ color: colors.C }}>C secure</span> ·{" "}
          <span style={{ color: colors.D }}>D tentative</span> · E no redshift
        </p>
        <p>
          Circles mark NIRSpec target coordinates. A nearby light source can be
          unrelated. Several observations may share a position.
        </p>
      </div>
      <div className="fieldRead">
        <div className="fieldTools">
          {[
            ["z 13.2 break", "goods-s-ultradeep_20128771"],
            ["z 12.48 carbon", "goods-s-ultradeep_20096216"],
            ["z 9.69 oxygen", "goods-s-deephst_6438"],
          ].map(([name, key]) => (
            <button
              key={key}
              aria-pressed={row.key === key}
              onClick={() => go(data.find((v) => v.key === key)!)}
            >
              {name}
            </button>
          ))}
        </div>
        <div className="fieldTools">
          <select
            aria-label="JADES target filter"
            value={group}
            onChange={(e) => {
              const g = e.target.value as keyof typeof groups;
              filter(g);
              select(groups[g][0]);
            }}
          >
            {Object.entries({
              sample: "z ≥ 7 spectra · A–C",
              all: "All target records",
              robust: "A/B · highly robust",
              secure: "C · secure",
              tentative: "D · tentative",
              unknown: "E · no redshift",
            }).map(([id, label]) => (
              <option key={id} value={id}>
                {label} (
                {groups[id as keyof typeof groups].length.toLocaleString(
                  "en-US",
                )}
                )
              </option>
            ))}
          </select>
          <select
            aria-label="NIRSpec observation"
            value={row.key}
            onChange={(e) => go(visible.find((v) => v.key === e.target.value)!)}
          >
            {visible.map((v) => (
              <option key={v.key} value={v.key}>
                {title(v)}
                {v.z !== null ? " · z " + v.z.toFixed(3) : ""}
              </option>
            ))}
          </select>
        </div>
        <h2>
          JADES {title(row)}{" "}
          <span>
            {row.z !== null ? "z = " + Number(row.z.toFixed(5)) : "No distance"}
          </span>
        </h2>
        <p style={{ color: colors[row.flag] }}>
          {row.flag} · {confidence[row.flag]}
        </p>
        <p className="fieldDirection">
          RA {row.ra.toFixed(7)}° · Dec {row.dec.toFixed(7)}°
        </p>
        <p>
          {row.date} · PRISM {(row.seconds / 3600).toFixed(2)} h ·{" "}
          {row.match ? "NIRCam DR3 #" + row.match : "No DR3 counterpart ID"}
        </p>
        {related.length > 0 && (
          <div className="fieldTools">
            Same DR3 match{" "}
            {related.map((v) => (
              <button key={v.key} onClick={() => go(v)}>
                {title(v)}
              </button>
            ))}
          </div>
        )}
        {model && row.z !== null ? (
          <>
            <div className="fieldValues">
              <div>
                <b>{model.lookback.toFixed(2)} Gyr</b>Lookback time
              </div>
              <div>
                <b>
                  {model.age < 1
                    ? (model.age * 1000).toFixed(0) + " Myr"
                    : model.age.toFixed(2) + " Gyr"}
                </b>
                Age at emission
              </div>
              <div>
                <b>{((model.comoving * PC) / 1000).toFixed(2)} Gly</b>Comoving
                distance
              </div>
            </div>
            <button
              onClick={() =>
                trace({
                  name:
                    "JADES " +
                    title(row) +
                    (row.flag === "D" ? " · tentative" : ""),
                  z: row.z!,
                })
              }
            >
              Trace light through time ↗
            </button>
          </>
        ) : (
          <p>
            No usable positive redshift. Distance and emission age are unknown.
          </p>
        )}
        {row.samples && row.z !== null ? (
          <Prism key={row.key} samples={row.samples} z={row.z} />
        ) : (
          <p>
            The local sample contains spectra for the 61 grade A–C observations
            at z ≥ 7.
          </p>
        )}
        {row.lines.length > 0 ? (
          <details open>
            <summary>PRISM line fits · S/N ≥ 3 ({row.lines.length})</summary>
            <div className="lineList">
              {row.lines.map(([name, v, err]) => (
                <div key={name}>
                  <span>{name}</span>
                  <span>
                    {v.toPrecision(4)} ± {err.toPrecision(3)}
                  </span>
                  <span>S/N {(v / err).toFixed(1)}</span>
                </div>
              ))}
            </div>
            <p>
              Integrated flux × 10⁻²⁰ erg s⁻¹ cm⁻² · five-pixel extraction.
              Blends may include multiple lines.
            </p>
          </details>
        ) : (
          <p>
            No five-pixel prism line fit passes the S/N ≥ 3 display cut. A
            spectral break can still constrain redshift.
          </p>
        )}
        {row.url && (
          <a href={row.url} target="_blank" rel="noreferrer">
            Original NIRSpec FITS ↗
          </a>
        )}
      </div>
      <div className="fieldCredits">
        <a
          href="https://archive.stsci.edu/hlsp/jades"
          target="_blank"
          rel="noreferrer"
        >
          JADES DR4 · GOODS-S ↗
        </a>{" "}
        · {release.targets.toLocaleString("en-US")} observation records on the
        Hubble XDF grid. Repeat observations are retained. The field is a narrow
        line of sight with incomplete targeting.{" "}
        <a href={release.source} target="_blank" rel="noreferrer">
          Catalog v1.2 ↗
        </a>
      </div>
    </div>
  );
}
function Prism({ samples, z }: { samples: Sample[]; z: number }) {
  const edge = 0.121567 * (1 + z);
  const [index, pick] = useState(() =>
    samples.reduce(
      (best, p, i) =>
        Math.abs(p[0] - edge) < Math.abs(samples[best][0] - edge) ? i : best,
      0,
    ),
  );
  const [wide, showAll] = useState(false);
  const [w, v, e] = samples[index];
  const a = samples[0][0],
    b = samples[samples.length - 1][0];
  const values = samples
    .flatMap(([, f]) => (f === null ? [] : [f]))
    .sort((a, b) => a - b);
  const low = Math.min(0, values[wide ? 0 : Math.floor(values.length * 0.015)]),
    high = Math.max(
      0.001,
      values[wide ? values.length - 1 : Math.floor(values.length * 0.995)],
    );
  const X = (l: number) => 40 + (480 * (l - a)) / (b - a),
    Y = (f: number) => 126 - (112 * (f - low)) / (high - low);
  const path = samples
    .map(([l, f], i) =>
      f === null
        ? ""
        : (i && samples[i - 1][1] !== null ? "L" : "M") +
          X(l).toFixed(2) +
          " " +
          Y(f).toFixed(2),
    )
    .join(" ");
  const errors = samples
    .map(([l, f, u]) =>
      f === null || u === null ? "" : `M${X(l)} ${Y(f - u)}V${Y(f + u)}`,
    )
    .join("");
  return (
    <div className="fieldPlot prism">
      <div className="fieldTools">
        <b>NIRSpec / PRISM</b>
        <button onClick={() => showAll(!wide)}>
          {wide ? "Clip outliers" : "Full flux range"}
        </button>
      </div>
      <svg
        viewBox="0 0 540 157"
        role="img"
        aria-label="Measured JWST prism spectrum with uncertainty bars"
        onPointerDown={(event) => {
          const mat = event.currentTarget.getScreenCTM();
          if (!mat) return;
          const px = new DOMPoint(event.clientX, event.clientY).matrixTransform(
            mat.inverse(),
          ).x;
          pick(
            samples.reduce(
              (best, p, i) =>
                Math.abs(X(p[0]) - px) < Math.abs(X(samples[best][0]) - px)
                  ? i
                  : best,
              0,
            ),
          );
        }}
      >
        <defs>
          <clipPath id="prismClip">
            <rect x="40" y="12" width="480" height="116" />
          </clipPath>
        </defs>
        <g clipPath="url(#prismClip)">
          <path d={"M40 " + Y(0) + "H520"} stroke="#586579" />
          <path stroke="#8fb6d0" opacity=".3" strokeWidth=".8" d={errors} />
          <path stroke="#8ddace" strokeWidth="1" fill="none" d={path} />
          <line
            x1={X(edge)}
            x2={X(edge)}
            y1="12"
            y2="128"
            stroke="#fbc47d"
            strokeDasharray="4 3"
          />
          <line
            x1={X(w)}
            x2={X(w)}
            y1="12"
            y2="128"
            stroke="#fff"
            opacity=".6"
          />
          {v !== null && <circle cx={X(w)} cy={Y(v)} r="3" fill="white" />}
        </g>
        <g fill="#cbd8df" fontSize="11">
          <text x="2" y="18">
            {high.toPrecision(2)}
          </text>
          <text x="2" y="126">
            {low.toPrecision(2)}
          </text>
          {[1, 2, 3, 4, 5].map((i) => (
            <text key={i} x={X(i)} y="146" textAnchor="middle">
              {i} µm
            </text>
          ))}
        </g>
      </svg>
      <label className="samples">
        Sample
        <input
          aria-label="Prism wavelength sample"
          type="range"
          min={0}
          max={samples.length - 1}
          value={index}
          onChange={(e) => pick(+e.target.value)}
        />
        <output>
          {w.toFixed(4)} µm · {v === null ? "missing" : v.toPrecision(3)}
          {e !== null ? " ± " + e.toPrecision(3) : ""}
        </output>
      </label>
      <p>
        Flux density × 10⁻²¹ erg s⁻¹ cm⁻² Å⁻¹ · 1σ bars · {samples.length}{" "}
        samples{!wide && " · outer flux values clipped for display"}
      </p>
      <p>
        Amber marks the expected Lyα wavelength at {edge.toFixed(3)} µm.
        Absorption can suppress the light blueward of this break. The marker
        alone does not establish a line detection.
      </p>
    </div>
  );
}
