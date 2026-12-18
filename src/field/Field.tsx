import { useComparison } from "./Comparison";
import { read } from "./resource";
import { Jades } from "./Jades";
import { useEffect, useState } from "react";
import release from "../../reports/hudf.json";
import { epoch } from "../sky/cosmology";
import { PC } from "../atlas/space";
import "./field.css";
type Line = [string, string, number, number, number, number, number];
type Entry = {
  id: number;
  ra: number;
  dec: number;
  x: number;
  y: number;
  z: number;
  sys: number | null;
  err: number | null;
  conf: number;
  depth: number;
  field: string;
  hst: string;
  ref: string;
  lines: Line[];
  old: [number, number, number, string][];
};
type Spectrum = {
  flux: (number | null)[];
  variance: (number | null)[];
  start: number;
  step: number;
};
type Dataset = { rows: Entry[]; size: number; spectrum: Spectrum };
type Props = {
  close: () => void;
  trace: (source: { name: string; z: number }) => void;
};
export function Field({ close, trace }: Props) {
  const [webb, switchTo] = useState(false);
  const [data, load] = useState<Dataset>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    Promise.all([
      read(release.catalog, "json", ctrl.signal),
      read(release.image, "jpg", ctrl.signal),
      read(release.footprint, "png", ctrl.signal),
    ])
      .then(([bytes]) => {
        if (!ctrl.signal.aborted)
          load(JSON.parse(new TextDecoder().decode(bytes)));
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, []);
  return (
    <div
      className="udf"
      role="dialog"
      aria-label="Hubble Ultra Deep Field"
      aria-modal="true"
    >
      <div className="fieldHead">
        <div>
          <small>THE OBSERVATORY　 /　 HST × VLT × JWST</small>
          <h1>Hubble Ultra Deep Field</h1>
        </div>
        <button autoFocus onClick={close}>
          ← Cosmic atlas
        </button>
      </div>
      <div className="fieldModes">
        <button aria-pressed={!webb} onClick={() => switchTo(false)}>
          MUSE · optical
        </button>
        <button aria-pressed={webb} onClick={() => switchTo(true)}>
          JWST · infrared
        </button>
      </div>
      {error ? (
        <p role="alert">
          Field files unavailable or damaged. Restore them with npm run
          data:field.
        </p>
      ) : data ? (
        <>
          <div hidden={webb}>
            <Explorer data={data} trace={trace} />
          </div>
          {webb && <Jades trace={trace} />}
        </>
      ) : (
        <p>Verifying the Hubble image and MUSE spectra…</p>
      )}
    </div>
  );
}
function Explorer({ data, trace }: { data: Dataset; trace: Props["trace"] }) {
  const comparison = useComparison("Hubble");
  const [row, select] = useState(() => data.rows.find((v) => v.id === 1037)!),
    [zoom, magnify] = useState(3),
    [show, toggle] = useState(true),
    [mask, cover] = useState(false),
    [solution, choose] = useState(-1),
    [line, setLine] = useState(0),
    [filter, narrow] = useState("all");
  const visible = data.rows.filter(
    (v) =>
      filter === "all" ||
      (filter === "high"
        ? v.z >= 5
        : filter === "revised"
          ? v.old.length
          : v.conf === 3),
  );
  const go = (v: Entry) => {
    select(v);
    setLine(0);
    choose(-1);
  };
  const { size } = data,
    span = size / zoom;
  const origin = (p: number) =>
    Math.min(size - span, Math.max(0, p - span / 2));
  const x = origin(row.x),
    y = origin(row.y),
    unit = span / 620;
  const z = solution < 0 ? row.z : row.old[solution][1];
  const model = z > 0.01 ? epoch(z) : null;
  const feature = row.lines[line];
  return (
    <div className="fieldColumns">
      <div>
        <div className="fieldTools">
          <label>
            Zoom
            <select
              aria-label="Zoom"
              value={zoom}
              onChange={(e) => magnify(+e.target.value)}
            >
              {[1, 3, 8, 20, 50].map((v) => (
                <option value={v} key={v}>
                  {v}×
                </option>
              ))}
            </select>
          </label>
          <label>
            <input
              type="checkbox"
              checked={show}
              onChange={() => toggle(!show)}
            />
            Sources
          </label>
          <label>
            <input
              type="checkbox"
              checked={mask}
              onChange={() => cover(!mask)}
            />
            MUSE footprint
          </label>
          <span>{(span * 0.06).toFixed(1)}″ across</span>
        </div>
        {comparison.controls}
        <svg
          className="fieldImage"
          role="img"
          aria-label="Deep field, north up and east left. Select a source near its marker."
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
                found = v;
                best = d;
              }
            }
            if (found) go(found);
          }}
        >
          {comparison.layers(x, y, span)}
          {mask && (
            <image
              href={"/cache/" + release.footprint + ".png"}
              width={size}
              height={size}
              opacity=".29"
              style={{
                mixBlendMode: "screen",
                filter: "sepia(1) hue-rotate(125deg) saturate(4)",
              }}
            />
          )}
          {show &&
            visible
              .filter(
                (v) =>
                  v.x >= x &&
                  v.x <= x + span &&
                  v.y >= y &&
                  v.y <= y + span &&
                  v.id !== row.id,
              )
              .map((v) => (
                <circle
                  key={v.id}
                  cx={v.x}
                  cy={v.y}
                  r={unit * (zoom === 1 ? 2 : 4)}
                  fill="none"
                  stroke={
                    v.conf === 3
                      ? "#7fe8df"
                      : v.conf === 2
                        ? "#acc7ff"
                        : "#ffc580"
                  }
                  opacity=".7"
                  strokeWidth={unit * 0.9}
                />
              ))}
          <circle
            cx={row.x}
            cy={row.y}
            r={unit * 13}
            fill="none"
            stroke="#fff"
            strokeWidth={unit * 1.6}
          />
          <text
            x={row.x + unit * 17}
            y={row.y - unit * 11}
            fill="#fff"
            fontSize={unit * 14}
            stroke="black"
            strokeWidth={unit * 3}
            paintOrder="stroke"
          >
            #{row.id}
          </text>
        </svg>
        {comparison.caption()}
        <p>
          North up · East left · 0.06″ per native pixel ·{" "}
          <span style={{ color: "#7fe8df" }}>High</span> /{" "}
          <span style={{ color: "#acc7ff" }}>medium</span> /{" "}
          <span style={{ color: "#ffc580" }}>low</span> redshift confidence
        </p>
        {mask && (
          <p>
            Shading marks positive MUSE mosaic exposure. Unshaded regions have
            no coverage in this map. Depth varies within the footprint.
          </p>
        )}
      </div>
      <div className="fieldRead">
        <div className="fieldTools">
          {(
            [
              [1037, "Oxygen doublet"],
              [852, "Distant Lyα"],
              [8213, "Revised redshift"],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              aria-pressed={row.id === id}
              onClick={() => {
                narrow("all");
                go(data.rows.find((v) => v.id === id)!);
                magnify(8);
              }}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="fieldTools">
          <select
            aria-label="Source filter"
            value={filter}
            onChange={(e) => {
              const f = e.target.value;
              narrow(f);
              go(
                data.rows.find(
                  (v) =>
                    f === "all" ||
                    (f === "high"
                      ? v.z >= 5
                      : f === "revised"
                        ? v.old.length
                        : v.conf === 3),
                )!,
              );
            }}
          >
            <option value="all">All sources</option>
            <option value="secure">High confidence</option>
            <option value="high">z ≥ 5</option>
            <option value="revised">Revised in DR2</option>
          </select>
          <label>
            Source
            <select
              aria-label="MUSE source"
              value={row.id}
              onChange={(e) =>
                go(visible.find((v) => v.id === +e.target.value)!)
              }
            >
              {visible.map((v) => (
                <option key={v.id} value={v.id}>
                  #{v.id} · z {v.z.toFixed(3)}
                </option>
              ))}
            </select>
          </label>
          <span>{visible.length.toLocaleString("en-US")} records</span>
        </div>
        <h2>
          MUSE #{row.id}　<span>z = {z.toFixed(6)}</span>
        </h2>
        <p className="fieldDirection">
          RA {row.ra.toFixed(7)}° · Dec {row.dec.toFixed(7)}°
        </p>
        <p>
          {row.field} · {row.depth.toFixed(1)} h · HST association {row.hst} ·
          DR2 confidence {row.conf}/3
        </p>
        {row.old.length > 0 && (
          <label>
            Distance solution
            <select value={solution} onChange={(e) => choose(+e.target.value)}>
              <option value={-1}>DR2 · z {row.z.toFixed(6)}</option>
              {row.old.map(([id, v, c], i) => (
                <option key={id} value={i}>
                  DR1 #{id} · z {v.toFixed(6)} · {c}/3
                </option>
              ))}
            </select>
          </label>
        )}
        {solution >= 0 && (
          <p className="oldZ">
            Historical DR1 identification, superseded in DR2. Only the distance
            calculation changes. Lines and coordinates below remain DR2
            measurements.
          </p>
        )}
        {model ? (
          <>
            <div className="fieldValues">
              <div>
                <b>{model.lookback.toFixed(2)} Gyr</b>Lookback time
              </div>
              <div>
                <b>{model.age.toFixed(2)} Gyr</b>Age at emission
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
                    "MUSE #" +
                    row.id +
                    (solution < 0 ? " DR2" : " DR1 interpretation"),
                  z,
                })
              }
            >
              Trace light through time ↗
            </button>
          </>
        ) : (
          <p>No expansion distance for stellar or very local redshifts.</p>
        )}
        <p>
          We see light emitted in the past. The image cannot show how the source
          looks today.
        </p>
        <hr />
        {feature ? (
          <>
            <label>
              DR2 line
              <select
                aria-label="Fitted line"
                value={line}
                onChange={(e) => setLine(+e.target.value)}
              >
                {row.lines.map(([id, group, w], i) => (
                  <option key={i} value={i}>
                    {id} · {group} · {w.toFixed(2)} Å
                  </option>
                ))}
              </select>
            </label>
            <p className="fieldFlux">
              Flux {feature[4].toPrecision(4)} ± {feature[5].toPrecision(3)} ×
              10⁻²⁰ erg s⁻¹ cm⁻² · S/N {feature[6].toFixed(1)}
            </p>
            <p>
              Rest {feature[3].toFixed(2)} Å (vacuum) · Fitted peak{" "}
              {feature[2].toFixed(2)} Å (air)
            </p>
            {row.id === 1037 ? (
              <Plot key={line} spectrum={data.spectrum} line={feature} />
            ) : (
              <p>
                Catalog fits with S/N ≥ 3. Choose Oxygen doublet for the full
                sampled spectrum.
              </p>
            )}
          </>
        ) : (
          <p>No fitted line passes this display’s S/N ≥ 3 cut.</p>
        )}
        <p>
          DR2 reference {row.ref} · z {row.z.toFixed(6)}
          {row.err !== null && " ± " + row.err.toPrecision(2)}
          {row.sys !== null && " · systemic z " + row.sys.toFixed(6)}. Distance
          uses the selected reference redshift and the horizon model.
        </p>
      </div>
      <div className="fieldCredits">
        <a
          target="_blank"
          rel="noreferrer"
          href="https://archive.stsci.edu/prepds/xdf/"
        >
          Hubble XDF · Illingworth et al. ↗
        </a>
        　F775W / F606W / F435W mapped to red, green and blue with a nonlinear
        stretch.　
        <a
          href="https://amused.univ-lyon1.fr/project/UDF/"
          target="_blank"
          rel="noreferrer"
        >
          VLT/MUSE HUDF DR2 · Bacon et al. ↗
        </a>
        　
        <a
          href="https://arxiv.org/abs/2211.08493"
          target="_blank"
          rel="noreferrer"
        >
          Methods ↗
        </a>
      </div>
    </div>
  );
}
function Plot({ spectrum: s, line }: { spectrum: Spectrum; line: Line }) {
  const [full, expand] = useState(false);
  const [sample, inspect] = useState(Math.round((line[2] - s.start) / s.step));
  const wave = s.start + sample * s.step;
  const flux = s.flux[sample],
    variance = s.variance[sample];
  const points = s.flux
    .map((v, i) => ({ v, w: s.start + i * s.step }))
    .filter((p) => full || Math.abs(p.w - line[2]) < 45);
  const a = points[0].w,
    b = points[points.length - 1].w,
    lo = Math.min(0, ...points.map((p) => p.v ?? 0)),
    hi = Math.max(1, ...points.map((p) => p.v ?? 0));
  const x = (w: number) => 40 + ((w - a) / (b - a)) * 468,
    y = (v: number) => 11 + ((hi - v) / (hi - lo)) * 105;
  const d = points
    .map(({ v, w }, i) =>
      v === null
        ? ""
        : (i && points[i - 1].v !== null ? "L" : "M") +
          x(w).toFixed(2) +
          " " +
          y(v).toFixed(2),
    )
    .join(" ");
  return (
    <div className="fieldPlot">
      <svg
        viewBox="0 0 524 147"
        onPointerDown={(event) => {
          const svg = event.currentTarget,
            mat = svg.getScreenCTM();
          if (!mat) return;
          const p = new DOMPoint(event.clientX, event.clientY).matrixTransform(
            mat.inverse(),
          );
          const w = a + Math.min(1, Math.max(0, (p.x - 40) / 468)) * (b - a);
          inspect(Math.round((w - s.start) / s.step));
        }}
        role="img"
        aria-label="MUSE reference spectrum, flux density versus observed wavelength"
      >
        <path d={"M40 10V116H508"} stroke="#465865" fill="none" />
        <path
          d={d}
          stroke="#8ddace"
          strokeWidth={full ? 0.65 : 1.6}
          fill="none"
        />
        <line
          x1={x(line[2])}
          x2={x(line[2])}
          y1="8"
          y2="117"
          stroke="#ffc77f"
          strokeDasharray="4 3"
        />
        {flux !== null && (
          <circle
            cx={x(wave)}
            cy={y(flux)}
            r="3.5"
            stroke="#06111a"
            fill="#fff"
          />
        )}
        <g fill="#d1d9df" fontSize="12">
          <text x="1" y="17">
            {hi.toFixed(0)}
          </text>
          <text x="1" y="116">
            {lo.toFixed(0)}
          </text>
          <text x="40" y="137">
            {a.toFixed(1)} Å
          </text>
          <text x="508" y="137" textAnchor="end">
            {b.toFixed(1)} Å
          </text>
          <text x="274" y="137" textAnchor="middle">
            Observed wavelength · air
          </text>
        </g>
      </svg>
      <label className="samples">
        Sample
        <input
          type="range"
          aria-label="Spectrum sample"
          min={Math.round((a - s.start) / s.step)}
          max={Math.round((b - s.start) / s.step)}
          value={sample}
          onChange={(e) => inspect(+e.target.value)}
        />
        <output>
          {wave.toFixed(2)} Å · {flux === null ? "missing" : flux.toFixed(2)}
          {variance !== null && variance >= 0
            ? " ± " + Math.sqrt(variance).toFixed(2) + " (1σ)"
            : ""}
        </output>
      </label>
      <button
        onClick={() => {
          inspect(Math.round((line[2] - s.start) / s.step));
          expand(!full);
        }}
      >
        {full ? "Zoom to line" : "Full spectrum"}
      </button>
      　{points.length.toLocaleString("en-US")} samples · 10⁻²⁰ erg s⁻¹ cm⁻² Å⁻¹
    </div>
  );
}
