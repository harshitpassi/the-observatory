import { useEffect, useRef, useState } from "react";
import { read } from "../field/resource";
import {
  covered,
  sectionRadius,
  separation,
  type Voids,
  type Method,
  type VoidRow,
} from "./voids";
import info from "../../reports/vast.json";
import "./voids.css";
export function VoidExplorer({ close }: { close: () => void }) {
  const [data, load] = useState<Voids>(),
    [error, fail] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    read(info.catalog, "json", ctrl.signal)
      .then((bytes) => {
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
      className="voids"
      role="dialog"
      aria-label="Void catalogs"
      aria-modal="true"
    >
      <div className="fieldHead">
        <div>
          <small>COSMIC WEB　 /　 SDSS DR7</small>
          <h1>Where are the voids?</h1>
        </div>
        <button autoFocus onClick={close}>
          ← Cosmic atlas
        </button>
      </div>
      {data ? (
        <Slices data={data} />
      ) : (
        <p>
          {error
            ? "Catalog missing or damaged. Run npm run data:voids."
            : "Checking the survey mask and 39,735 component spheres…"}
        </p>
      )}
    </div>
  );
}
const methods: Method[] = ["VoidFinder", "VIDE", "REVOLVER"];
const size = 760,
  depth = 456;
// A constant equatorial Cartesian Z slice, with negative X at the top.
const px = (y: number) => 380 - y * 1.1,
  py = (x: number) => 20 + (x + 340) * 1.1;
const sx = 1.1,
  sy = 1.1;
function Slices({ data }: { data: Voids }) {
  const [method, change] = useState<Method>("VoidFinder"),
    [row, select] = useState(data.VoidFinder[4]),
    [height, slice] = useState(data.VoidFinder[4].z),
    [edges, include] = useState(true);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [probe, locate] = useState("");
  const [visible, count] = useState(0);
  const choose = (m: Method, v: VoidRow) => {
    change(m);
    select(v);
    slice(v.z);
    locate("");
  };
  const list = (m: Method) => data[m].filter((v) => edges || !v.edge);
  const near = (m: Method) =>
    list(m).reduce((a, b) =>
      separation(a, row) <= separation(b, row) ? a : b,
    );
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx) return;
    const mask = ctx.createImageData(size, depth);
    for (let j = 0; j < depth; j++)
      for (let i = 0; i < size; i++) {
        const k = (j * size + i) * 4,
          inside = covered(data, (j - 20) / sy - 340, (380 - i) / sx, height);
        mask.data[k] = inside ? 26 : 5;
        mask.data[k + 1] = inside ? 46 : 9;
        mask.data[k + 2] = inside ? 64 : 15;
        mask.data[k + 3] = 255;
      }
    ctx.putImageData(mask, 0, 0);
    // Use the same angular/radial support for display and pointer selection.
    ctx.save();
    ctx.beginPath();
    for (let j = 0; j < depth; j++) {
      let begin = -1;
      for (let i = 0; i <= size; i++) {
        const valid = i < size && mask.data[(j * size + i) * 4] === 26;
        if (valid && begin < 0) begin = i;
        if (!valid && begin >= 0) {
          ctx.rect(begin, j, i - begin, 1);
          begin = -1;
        }
      }
    }
    ctx.clip();
    let n = 0;
    const paint = (v: VoidRow, selected: boolean) => {
      ctx.beginPath();
      let hit = false;
      for (const [x, y, z, r] of v.parts ?? [[v.x, v.y, v.z, v.re]]) {
        const radius = sectionRadius(r, z - height);
        if (!radius) continue;
        hit = true;
        ctx.moveTo(px(y) + radius * sx, py(x));
        ctx.ellipse(px(y), py(x), radius * sx, radius * sy, 0, 0, 2 * Math.PI);
      }
      if (!hit) return;
      if (!selected) n++;
      ctx.fillStyle = selected
        ? "#93f2dcba"
        : v.edge
          ? "#e99f674d"
          : "#73b7ff65";
      ctx.fill();
      if (!v.parts) {
        ctx.strokeStyle = selected ? "#98ffe7" : v.edge ? "#eeaf77" : "#87bcdc";
        ctx.stroke();
      }
      if (selected) {
        ctx.strokeStyle = "#fff";
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(px(v.y), py(v.x), 5, 0, Math.PI * 2);
        ctx.stroke();
      }
    };
    for (const v of list(method)) paint(v, false);
    paint(row, true);
    ctx.restore();
    ctx.fillStyle = "#e0eaf2";
    ctx.fillRect(24, depth - 12, 110, 2);
    ctx.font = "13px system-ui";
    ctx.fillText("100 h⁻¹ Mpc", 24, depth - 19);
    count(n);
  }, [data, height, edges, row, method]);
  return (
    <div className="voidGrid">
      <div>
        <canvas
          ref={canvas}
          width={size}
          height={depth}
          aria-label="Cartesian slice of the SDSS survey. Select a covered position."
          onPointerDown={(e) => {
            const b = e.currentTarget.getBoundingClientRect(),
              x = (((e.clientY - b.top) * depth) / b.height - 20) / sy - 340,
              y = (380 - ((e.clientX - b.left) * size) / b.width) / sx;
            if (!covered(data, x, y, height)) {
              locate("Outside the survey mask · coverage unknown");
              return;
            }
            const hit = list(method).filter((v) =>
              (v.parts ?? [[v.x, v.y, v.z, v.re]]).some(
                ([a, b, c, r]) => Math.hypot(x - a, y - b, height - c) <= r,
              ),
            );
            if (!hit.length) {
              locate("Inside the survey mask · no displayed region here");
              return;
            }
            select(hit[0]);
            locate(
              hit.length +
                " intersecting region" +
                (hit.length === 1 ? "" : "s") +
                " at this position",
            );
          }}
        />
        <p>Equatorial Cartesian plane · −X up · +Y left</p>
        <p aria-live="polite">
          {probe ||
            "Pick a region to inspect it. The dark exterior has unknown coverage."}
        </p>
        <label>
          Slice Z
          <input
            type="range"
            min="-25"
            max="332"
            step=".1"
            aria-label="Void slice Z"
            value={height}
            onChange={(e) => {
              slice(+e.target.value);
              locate("");
            }}
          />
          {height.toFixed(1)} h⁻¹ Mpc
        </label>
      </div>
      <div>
        <small>COMPARE DEFINITIONS　 /　 PLANCK 2018</small>
        <div className="voidMethods">
          {methods.map((m) => (
            <button
              key={m}
              aria-pressed={method === m}
              onClick={() => choose(m, near(m))}
            >
              {m}
              <b>{list(m).length.toLocaleString("en-US")}</b>
            </button>
          ))}
        </div>
        <label>
          <input
            type="checkbox"
            checked={edges}
            onChange={() => {
              if (edges && row.edge) {
                const v = data[method]
                  .filter((v) => !v.edge)
                  .reduce((a, b) =>
                    separation(a, row) < separation(b, row) ? a : b,
                  );
                choose(method, v);
              }
              include(!edges);
            }}
          />
          Include boundary and near-edge records
        </label>
        <p>
          Changing method selects the nearest three-dimensional center. The
          catalogs use different definitions, so these are neighboring regions
          with no guaranteed one-to-one match.
        </p>
        <h2>
          {method} {row.parts ? "#" : "row "}
          {row.id}
        </h2>
        <label>
          Inspect
          <select
            aria-label="Void record"
            value={row.id}
            onChange={(e) =>
              choose(
                method,
                data[method].find((v) => v.id === +e.target.value)!,
              )
            }
          >
            {list(method).map((v) => (
              <option key={v.id} value={v.id}>
                {v.id} · Rₑ {v.re.toFixed(2)} h⁻¹ Mpc
              </option>
            ))}
          </select>
          <button onClick={() => choose(method, row)}>Center slice</button>
        </label>
        <div className="fieldValues">
          <div>
            <b>{row.re.toFixed(2)}</b>Effective radius
          </div>
          <div>
            <b>{row.d.toFixed(1)}</b>Center distance
          </div>
          <div>
            <b>{visible}</b>In this slice
          </div>
        </div>
        <p>
          Comoving h⁻¹ Mpc · RA {row.ra.toFixed(2)}° · Dec {row.dec.toFixed(2)}°
        </p>
        <p className="edgeInfo">
          {row.parts
            ? ["Interior", "Extends beyond mask", "Sphere center near mask"][
                row.edge
              ]
            : "Boundary area " +
              (100 * row.share!).toFixed(1) +
              "% · " +
              (row.edge ? "above" : "at or below") +
              " 10% cut"}
        </p>
        <p>
          {row.parts
            ? "VoidFinder joins overlapping empty spheres. This record has " +
              row.parts.length +
              " component spheres. The slice shows their union. The white marker locates the catalog’s maximal sphere center in projection."
            : "V² builds regions from Voronoi cells. This view uses equal-volume spheres around published centers, so outlines approximate the regions. The white marker shows the projected center."}
        </p>
        <p>
          <span style={{ color: "#88bfff" }}>Blue · interior</span>　
          <span style={{ color: "#efb079" }}>Amber · boundary</span>　
          <span style={{ color: "#89efd4" }}>Mint · selected</span>
        </p>
        <p>
          The blue-gray background shows the released VoidFinder direction and
          distance mask in one-degree cells. Other methods can differ at the
          edges. Dark areas are unobserved in this mask. A void can contain
          galaxies.
        </p>
        <p>
          <a href={info.paper} target="_blank" rel="noreferrer">
            Douglass, Veyrat &amp; BenZvi ↗
          </a>{" "}
          ·{" "}
          <a href={info.url} target="_blank" rel="noreferrer">
            VAST 1.3.1 ↗
          </a>{" "}
          · CC BY 4.0 · SDSS DR7 to z = 0.114
        </p>
      </div>
    </div>
  );
}
