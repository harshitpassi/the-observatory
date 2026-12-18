import { ClusterField } from "./ClusterField";
import { ClusterNeighbors } from "./ClusterNeighbors";
import { useMemo, useState, useRef, useEffect } from "react";
import {
  associate,
  differentDepths,
  clusterMark,
  separation,
  xSource,
  pSource,
  type Association,
  type Catalogs,
} from "./clusters";
import type { Mark } from "./space";
import { skyPosition } from "../sky/healpix";
import "./clusters.css";
const names = [
  "All detections",
  "Both catalogs",
  "X-ray only",
  "SZ only",
  "No SZ redshift",
  "Redshift difference > 0.01",
];
const colors = ["#b0c7cf", "#e9b673", "#70d7df", "#b093f0", "#7b8899"];
function type(r: Association) {
  return r.x ? (r.p ? 1 : 2) : r.p?.z ? 3 : 4;
}
function position(r: Association, mass: boolean) {
  if (mass) return [65 + (640 * r.x!.mass) / 23, 380 - (350 * r.p!.mass!) / 23];
  const c = r.p ?? r.x!;
  const [x, y] = skyPosition(c.ra, c.dec, 180);
  return [15 + 690 * x, 38 + 345 * y];
}
function Plot({
  rows,
  active,
  mass,
  pick,
}: {
  rows: Association[];
  active?: Association;
  mass: boolean;
  pick: (r: Association) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const points = useMemo(
    () => rows.map((r) => ({ r, xy: position(r, mass) })),
    [rows, mass],
  );
  useEffect(() => {
    const ctx = ref.current!.getContext("2d")!;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 720, 428);
    ctx.font = "12px system-ui";
    ctx.strokeStyle = "#233440";
    ctx.fillStyle = "#9cb3c5";
    ctx.textAlign = "center";
    if (mass) {
      for (let n = 0; n <= 20; n += 5) {
        const x = 65 + (640 * n) / 23,
          y = 380 - (350 * n) / 23;
        ctx.beginPath();
        ctx.moveTo(x, 30);
        ctx.lineTo(x, 380);
        ctx.moveTo(65, y);
        ctx.lineTo(705, y);
        ctx.stroke();
        ctx.fillText(String(n), x, 399);
        ctx.fillText(String(n), 43, y + 4);
      }
      ctx.fillText("MCXC · X-ray M₅₀₀ (10¹⁴ M☉)", 385, 422);
      ctx.fillText("Planck · SZ mass proxy (10¹⁴ M☉)", 161, 16);
      ctx.strokeStyle = "#c6c9ca88";
      ctx.setLineDash([4, 5]);
      ctx.beginPath();
      ctx.moveTo(65, 380);
      ctx.lineTo(705, 30);
      ctx.stroke();
      ctx.setLineDash([]);
    } else {
      ctx.beginPath();
      ctx.ellipse(360, 210.5, 345, 172.5, 0, 0, Math.PI * 2);
      ctx.fillStyle = "#091522";
      ctx.fill();
      ctx.stroke();
      for (let lat = -60; lat <= 60; lat += 30) {
        const [x, y] = skyPosition(0, lat, 180);
        ctx.beginPath();
        ctx.moveTo(15 + 690 * (1 - x), 38 + 345 * y);
        ctx.lineTo(15 + 690 * x, 38 + 345 * y);
        ctx.stroke();
      }
      for (let l = 30; l < 360; l += 30) {
        ctx.beginPath();
        for (let b = -89; b <= 89; b += 2) {
          const [x, y] = skyPosition(l, b, 180);
          ctx.lineTo(15 + 690 * x, 38 + 345 * y);
        }
        ctx.stroke();
      }
      ctx.fillStyle = "#96afc2";
      ctx.fillText("North celestial pole", 360, 23);
      ctx.fillText("Right ascension increases left  ·  J2000", 360, 409);
    }
    for (const {
      r,
      xy: [x, y],
    } of points) {
      ctx.beginPath();
      ctx.fillStyle = differentDepths(r) ? "#ff8275" : colors[type(r)];
      ctx.globalAlpha = mass ? 0.75 : 0.85;
      ctx.arc(x, y, mass ? 2.4 : type(r) === 4 ? 1.2 : 1.75, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
    if (active) {
      const [x, y] = position(active, mass);
      ctx.strokeStyle = "#fff";
      if (mass && active.p?.upper && active.p.lower) {
        const top = y - (350 * active.p.upper) / 23,
          bottom = y + (350 * active.p.lower) / 23;
        ctx.beginPath();
        ctx.moveTo(x, top);
        ctx.lineTo(x, bottom);
        for (const edge of [top, bottom]) {
          ctx.moveTo(x - 5, edge);
          ctx.lineTo(x + 5, edge);
        }
        ctx.stroke();
      }
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y, 8, 0, Math.PI * 2);
      ctx.stroke();
      ctx.lineWidth = 1;
    }
  }, [points, mass, active]);
  return (
    <canvas
      ref={ref}
      width="1440"
      height="856"
      aria-label={
        mass
          ? "Matched cluster masses"
          : "Equatorial map of galaxy cluster detections"
      }
      onPointerDown={(e) => {
        const box = e.currentTarget.getBoundingClientRect(),
          x = ((e.clientX - box.left) / box.width) * 720,
          y = ((e.clientY - box.top) / box.height) * 428;
        let best = 11,
          found: Association | undefined;
        for (const a of points) {
          const d = Math.hypot(x - a.xy[0], y - a.xy[1]);
          if (d < best) {
            best = d;
            found = a.r;
          }
        }
        if (found) pick(found);
      }}
    />
  );
}
export function ClusterBrowser({
  catalog,
  close,
  visit,
  initial,
  error,
}: {
  catalog?: Catalogs;
  close: () => void;
  visit: (m: Mark) => void;
  initial: string;
  error: boolean;
}) {
  const rows = useMemo(() => (catalog ? associate(catalog) : []), [catalog]);
  const [query, search] = useState(""),
    [filter, set] = useState(0),
    [id, select] = useState(initial),
    [view, setView] = useState<"sky" | "mass" | "images" | "volume">("sky"),
    [minSNR, signal] = useState(0),
    [limit, cap] = useState(0);
  const mass = view === "mass";
  const filtered = useMemo(
    () =>
      rows.filter(
        (r) =>
          (mass
            ? type(r) === 1
            : filter === 0 ||
              (filter === 5 && differentDepths(r)) ||
              type(r) === filter ||
              (filter === 3 && type(r) === 4)) &&
          (!minSNR || (!!r.p && r.p.snr >= minSNR)) &&
          (!limit || ((r.p ?? r.x)!.z != null && (r.p ?? r.x)!.z! <= limit)) &&
          r.aliases.includes(
            query
              .toLowerCase()
              .trim()
              .replace(/^mcxc /, ""),
          ),
      ),
    [rows, mass, filter, query, minSNR, limit],
  );
  const active =
    filtered.find((r) => r.id === id || "MCXC " + r.x?.id === id) ??
    filtered[0];
  const p = active?.p,
    x = active?.x;
  return (
    <div
      className="clusterBrowser"
      role="dialog"
      aria-label="Galaxy clusters"
      aria-modal="true"
    >
      <header>
        <div>
          <small>THE OBSERVATORY　 /　 LARGE-SCALE STRUCTURE</small>
          <h1>Galaxy clusters</h1>
        </div>
        <button autoFocus onClick={close}>
          ← Cosmic atlas
        </button>
      </header>
      {error ? (
        <p role="alert">
          Missing or damaged cluster data. Run npm run data:clusters.
        </p>
      ) : !catalog ? (
        <p>Reading X-ray and microwave catalogs…</p>
      ) : (
        <>
          <div className="clusterActions">
            <button
              aria-pressed={view === "sky"}
              onClick={() => setView("sky")}
            >
              Sky map
            </button>
            <button aria-pressed={mass} onClick={() => setView("mass")}>
              Compare masses
            </button>
            <button
              aria-pressed={view === "images"}
              onClick={() => setView("images")}
            >
              Survey images
            </button>
            <button
              aria-pressed={view === "volume"}
              onClick={() => setView("volume")}
            >
              Neighborhood
            </button>
            <input
              type="search"
              aria-label="Find a cluster"
              value={query}
              placeholder="Coma, A3558, PSZ2…"
              onChange={(e) => search(e.target.value)}
            />
            <select
              aria-label="Cluster selection"
              value={mass ? 1 : filter}
              disabled={mass}
              onChange={(e) => set(+e.target.value)}
            >
              {names.map((n, i) => (
                <option key={n} value={i}>
                  {n}
                </option>
              ))}
            </select>
            <select
              aria-label="Minimum SZ signal to noise"
              value={minSNR}
              onChange={(e) => signal(+e.target.value)}
            >
              <option value={0}>Any signal</option>
              {[5, 7, 10, 15, 25].map((s) => (
                <option key={s} value={s}>
                  SZ S/N ≥ {s}
                </option>
              ))}
            </select>
            <select
              aria-label="Maximum cluster redshift"
              value={limit}
              onChange={(e) => cap(+e.target.value)}
            >
              <option value={0}>Any redshift</option>
              {[0.05, 0.1, 0.25, 0.5, 1].map((z) => (
                <option key={z} value={z}>
                  z ≤ {z}
                </option>
              ))}
            </select>
            <button
              onClick={() => {
                set(0);
                signal(0);
                cap(0);
                search("");
                setView("sky");
                select(initial);
              }}
            >
              Reset
            </button>
          </div>
          <div className="clusterGrid">
            <div>
              {!active && view !== "sky" && view !== "mass" ? (
                <p>Select a matching entry to inspect this view.</p>
              ) : view === "images" && active ? (
                <ClusterField key={active.id} row={active} />
              ) : view === "volume" && active && catalog ? (
                <ClusterNeighbors
                  row={active}
                  initialOrigin={id === active.p?.id ? "p" : "x"}
                  catalog={catalog}
                  follow={(id) => {
                    search("");
                    set(0);
                    signal(0);
                    cap(0);
                    select(id);
                  }}
                />
              ) : (
                <>
                  <Plot
                    rows={filtered}
                    mass={mass}
                    active={active}
                    pick={(r) => select(r.id)}
                  />
                  <div className="clusterKey">
                    {mass ? (
                      <span>
                        Dashed line · equal estimates　 Vertical bar · selected
                        SZ error
                      </span>
                    ) : (
                      [
                        "Linked",
                        "X-ray",
                        "SZ with redshift",
                        "SZ without redshift",
                      ].map((s, i) => (
                        <span key={s} style={{ color: colors[i + 1] }}>
                          ● {s}
                        </span>
                      ))
                    )}
                    <span style={{ color: "#ff8275" }}>● |Δz| &gt; 0.01</span>
                  </div>
                  <p>
                    {mass
                      ? "X-ray luminosity and the microwave signal give different estimates of cluster mass. The two methods share calibration assumptions. The vertical axis reports the Planck proxy."
                      : "Hot gas in galaxy clusters emits X-rays and scatters microwave background photons. This scattering produces the thermal Sunyaev–Zeldovich (SZ) effect."}
                  </p>
                  <p>
                    1,743 MCXC clusters · 1,653 PSZ2 detections · 551 links to
                    550 distinct X-ray entries. Red flags highlight different
                    redshifts using a display threshold. Catalog footprints and
                    detection limits differ. Linked points use Planck
                    coordinates and redshift for filtering.
                  </p>
                </>
              )}
            </div>
            <div className="clusterCard">
              <label>
                {filtered.length.toLocaleString("en-US")} entries
                <select
                  aria-label="Cluster entry"
                  value={active?.id ?? ""}
                  onChange={(e) => select(e.target.value)}
                >
                  {filtered.map((r) => (
                    <option key={r.id} value={r.id}>
                      {[r.x?.name || r.x?.other, r.id]
                        .filter(Boolean)
                        .join(" · ")}
                    </option>
                  ))}
                </select>
              </label>
              {!active ? (
                <p>
                  No matches. Clear the search or change the catalog selection.
                </p>
              ) : (
                <>
                  <h2>{x?.name || x?.other || p?.id}</h2>
                  {differentDepths(active) && (
                    <p className="depthWarning">
                      Redshifts differ by {Math.abs(x!.z - p!.z!).toFixed(4)}.
                      These measurements may describe different structures along
                      the line of sight. Each 3D link uses its own redshift.
                    </p>
                  )}
                  {x && (
                    <div className="xCluster">
                      <a href={xSource} target="_blank" rel="noreferrer">
                        MCXC {x.id} ↗
                      </a>
                      <p>
                        {x.cat} · z {x.z} · {x.ra.toFixed(4)}°,{" "}
                        {x.dec.toFixed(4)}°
                      </p>
                      <p>
                        0.1–2.4 keV · L₅₀₀ {x.lum.toPrecision(4)} × 10⁴⁴ erg/s
                      </p>
                      <p>
                        M₅₀₀ {x.mass.toFixed(4)} × 10¹⁴ M☉ · R₅₀₀ {x.radius} Mpc
                      </p>
                      <button onClick={() => visit(clusterMark(x)!)}>
                        View X-ray position in 3D ↗
                      </button>
                    </div>
                  )}
                  {p && (
                    <div className="szCluster">
                      <a href={pSource} target="_blank" rel="noreferrer">
                        {p.id} ↗
                      </a>
                      <p>
                        {p.z ? "z " + p.z : "No redshift · sky only"} ·{" "}
                        {p.ra.toFixed(4)}°, {p.dec.toFixed(4)}°
                      </p>
                      <p>
                        Signal to noise {p.snr.toFixed(2)} · 95% position error{" "}
                        {p.posError.toFixed(2)}′
                      </p>
                      <p>
                        Y₅R₅₀₀ {p.y.toFixed(3)} ± {p.error.toFixed(3)} × 10⁻³
                        arcmin²
                      </p>
                      {p.mass && (
                        <p>
                          SZ mass {p.mass.toFixed(3)} +{p.upper?.toFixed(3)} / −
                          {p.lower?.toFixed(3)} × 10¹⁴ M☉
                        </p>
                      )}
                      {p.zID && <p>Redshift source · {p.zID}</p>}
                      {p.val < 0 && <p>Unconfirmed candidate</p>}
                      {p.infrared === 1 && (
                        <p>Heavy infrared contamination flagged</p>
                      )}
                      {p.notes && <p>{p.notes}</p>}
                      {p.z && (
                        <button onClick={() => visit(clusterMark(p)!)}>
                          View SZ position in 3D ↗
                        </button>
                      )}
                    </div>
                  )}
                  {x && p && (
                    <p className="clusterOffset">
                      Published association · {separation(x, p).toFixed(2)}′
                      between centers
                    </p>
                  )}
                </>
              )}
            </div>
          </div>
          <p>
            R₅₀₀ encloses a mean density 500 times the critical density at the
            cluster redshift. M₅₀₀ is the mass inside it. Planck’s mass errors
            are statistical. Only entries with a positive redshift can enter the
            3D atlas.
          </p>
        </>
      )}
    </div>
  );
}
