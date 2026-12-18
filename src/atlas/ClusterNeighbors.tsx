import { useMemo, useState } from "react";
import { neighborhood, type Catalogs, type Association } from "./clusters";
export function ClusterNeighbors({
  row,
  initialOrigin,
  catalog,
  follow,
}: {
  row: Association;
  initialOrigin: string;
  catalog: Catalogs;
  follow: (id: string) => void;
}) {
  const [radius, setRadius] = useState(60),
    [tilt, rotate] = useState(0),
    [depth, slice] = useState(100),
    [selected, pick] = useState(""),
    [center, focus] = useState(initialOrigin);
  const anchor = (center === "x" ? (row.x ?? row.p) : (row.p ?? row.x))!;
  const all = useMemo(() => neighborhood(catalog, anchor), [catalog, anchor]);
  if (!anchor.z)
    return (
      <p>
        There is no catalog redshift for this detection. Select another entry to
        explore a volume.
      </p>
    );
  const theta = (tilt * Math.PI) / 180,
    s = Math.sin(theta),
    c = Math.cos(theta);
  const scale = 194 / radius;
  const hits = all
    .filter(
      (v) =>
        v.distance <= radius &&
        Math.abs(v.along * c - v.north * s) <= (radius * depth) / 100,
    )
    .map((v) => ({
      ...v,
      x: 226 - v.east * scale,
      y: 223 - (v.north * c + v.along * s) * scale,
    }));
  const chosen =
    hits.find((v) => v.entry.id === selected) ??
    hits.find((v) => v.entry.id === anchor.id) ??
    hits[0];
  const count = hits.filter((h) => "lum" in h.entry).length;
  const label = (v: typeof chosen) =>
    "lum" in v.entry
      ? (v.entry.name || v.entry.other) + " · MCXC " + v.entry.id
      : v.entry.id;
  return (
    <div className="neighbors">
      <div className="clusterActions">
        <label>
          Radius{" "}
          <select value={radius} onChange={(e) => setRadius(+e.target.value)}>
            {[15, 30, 60, 120, 250].map((r) => (
              <option key={r} value={r}>
                {r} Mpc
              </option>
            ))}
          </select>
        </label>
        {row.x && row.p && (
          <label>
            Origin{" "}
            <select
              value={center}
              onChange={(e) => {
                focus(e.target.value);
                pick("");
              }}
            >
              <option value="x">X-ray center</option>
              <option value="p">SZ center</option>
            </select>
          </label>
        )}
        <button onClick={() => rotate(tilt === 90 ? 0 : 90)}>
          {tilt === 90 ? "Face on" : "View along depth"}
        </button>
      </div>
      <div className="volumeGrid">
        <svg
          viewBox="0 0 452 456"
          role="img"
          aria-label="Rotated cluster neighborhood in redshift space"
          onPointerDown={(e) => {
            const box = e.currentTarget.getBoundingClientRect();
            const x = ((e.clientX - box.left) * 452) / box.width,
              y = ((e.clientY - box.top) * 456) / box.height;
            let d = 13;
            for (const h of hits) {
              const r = Math.hypot(x - h.x, y - h.y);
              if (r < d) {
                pick(h.entry.id);
                d = r;
              }
            }
          }}
        >
          <circle cx={226} cy={223} r={194} fill="#081521" />
          {[0.25, 0.5, 0.75, 1].map((f) => (
            <circle
              key={f}
              cx={226}
              cy={223}
              r={194 * f}
              fill="none"
              stroke="#294052"
            />
          ))}
          <path
            d="M32 223H420 M226 29V417"
            stroke="#354552"
            strokeDasharray="4 5"
          />
          <text x={226} y={16}>
            {tilt === 0
              ? "North"
              : tilt === 90
                ? "Farther away"
                : "North ↔ distance"}
          </text>
          <text x={226} y={442}>
            {tilt === 0
              ? "South"
              : tilt === 90
                ? "Toward us"
                : "South ↔ distance"}
          </text>
          <text x={14} y={228}>
            E
          </text>
          <text x={437} y={228}>
            W
          </text>
          {hits.map((v) => (
            <circle
              key={v.entry.id}
              cx={v.x}
              cy={v.y}
              r={"lum" in v.entry ? 4 : 7}
              stroke={"lum" in v.entry ? "#75e2de" : "#ffbb78"}
              fill={"lum" in v.entry ? "#75e2de85" : "none"}
              strokeWidth="1.5"
            />
          ))}
          <circle
            cx={chosen.x}
            cy={chosen.y}
            r={11}
            stroke="#fff"
            strokeWidth="1.5"
            fill="none"
          />
        </svg>
        <div className="volumeRead">
          <div>
            <b>{count} X-ray</b> · <strong>{hits.length - count} SZ</strong>
          </div>
          <label>
            Tilt {tilt}°
            <input
              aria-label="Neighborhood tilt"
              type="range"
              value={tilt}
              min="0"
              max="90"
              onChange={(e) => rotate(+e.target.value)}
            />
          </label>
          <label>
            Slice thickness {((radius * 2 * depth) / 100).toFixed(1)} Mpc
            <input
              aria-label="Slice thickness"
              type="range"
              value={depth}
              min={1}
              max={100}
              onChange={(e) => slice(+e.target.value)}
            />
          </label>
          <label>
            Inspect a detection
            <select
              aria-label="Nearby detection"
              value={chosen.entry.id}
              onChange={(e) => pick(e.target.value)}
            >
              {hits.map((h) => (
                <option key={h.entry.id} value={h.entry.id}>
                  {label(h)}
                </option>
              ))}
            </select>
          </label>
          <p>{label(chosen)}</p>
          <p>{chosen.distance.toFixed(2)} Mpc from origin</p>
          <p>Line of sight {chosen.along.toFixed(2)} Mpc</p>
          <button
            onClick={() => {
              focus("lum" in chosen.entry ? "x" : "p");
              pick("");
              follow(("lum" in chosen.entry ? "MCXC " : "") + chosen.entry.id);
            }}
          >
            Center on detection
          </button>
        </div>
      </div>
      <p>
        Comoving distances use redshift, H₀ = 70 and Ωₘ = 0.3. Local motion can
        distort depth. This sphere includes both full catalogs, so linked
        detections can appear twice. Its radius is a viewing choice and does not
        define supercluster membership.
      </p>
    </div>
  );
}
