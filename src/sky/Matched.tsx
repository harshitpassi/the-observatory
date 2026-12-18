import { ColdSpot } from "./ColdSpot";
import { useState, useEffect, useRef } from "react";
import data from "../../reports/matched.json";
import { read } from "./planck";
import { skyAt, renderSky, skyPosition } from "./healpix";
const { rows, stats } = data;
const fmt = (value: number) => value.toFixed(2);
const scaleX = (i: number) => 70 + 54 * i;
const scaleY = (n: number) => 303 - n * 0.3;
function Power() {
  const [i, set] = useState(0),
    row = rows[i];
  const line = (key: keyof typeof row) =>
    rows.map((r, j) => scaleX(j) + "," + scaleY(r[key]));
  return (
    <div className="pairedPower">
      <p>
        Large-scale temperature patterns shared by the two spacecraft. The amber
        curve shows what the Planck ΛCDM model predicts through the same beam
        and sky mask.
      </p>
      <svg
        role="img"
        aria-label="Planck and WMAP cross-power on the shared sky, multipoles 2 through 17"
        viewBox="0 0 940 356"
        onPointerDown={(e) => {
          const r = e.currentTarget.getBoundingClientRect();
          set(
            Math.min(
              15,
              Math.max(
                0,
                Math.round((((e.clientX - r.left) * 940) / r.width - 70) / 54),
              ),
            ),
          );
        }}
      >
        <text x="70" y="16">
          Masked Dℓ (µK²)
        </text>
        <text x="880" y="16" textAnchor="end">
          Smaller angles →
        </text>
        {[0, 200, 400, 600, 800].map((n) => (
          <g key={n}>
            <path d={`M70 ${scaleY(n)}H880`} stroke="#283440" />
            <text x="58" y={scaleY(n) + 5} textAnchor="end">
              {n}
            </text>
          </g>
        ))}
        <polygon
          points={line("hi").concat(line("lo").reverse()).join(" ")}
          fill="#f6b05224"
        />
        <polyline
          points={line("model").join(" ")}
          fill="none"
          stroke="#f5b362"
          strokeWidth="2.3"
        />
        <path
          d={`M${scaleX(i)} 30V303`}
          stroke="#d7e7ef"
          strokeDasharray="3 4"
        />
        <polyline
          points={line("cross").join(" ")}
          fill="none"
          stroke="#7dc5ef"
          strokeWidth="1.8"
        />
        {rows.map((r, j) => (
          <g key={j}>
            <circle
              cx={scaleX(j)}
              cy={scaleY(r.cross)}
              r={i === j ? 6 : 4}
              fill={i === j ? "#fff" : "#7dc5ef"}
            />
            <text x={scaleX(j)} y="325" textAnchor="middle">
              {r.ell}
            </text>
          </g>
        ))}
        <text x="470" y="351" textAnchor="middle">
          Angular multipole ℓ
        </text>
      </svg>
      <input
        aria-label="Shared sky multipole"
        type="range"
        min="2"
        max="17"
        value={row.ell}
        onChange={(e) => set(+e.target.value - 2)}
      />
      <div className="skyread" aria-live="polite">
        ℓ {row.ell} · ≈ {(180 / row.ell).toFixed(1)}°　{" "}
        <b>Cross {fmt(row.cross)}</b>　 Model {fmt(row.model)}　 WMAP{" "}
        {fmt(row.wmap)}　 Planck {fmt(row.planck)} µK²
      </div>
      <p>
        Blue shows the measured cross-power. The shaded band spans the middle
        68% of 256 simulated skies with cosmic variance alone. Gaps mix angular
        scales, so neighboring points can move together. The two individual
        powers include noise.
      </p>
      <p>
        These cut-sky values differ from the full-sky estimates in Angular
        power. The comparison stops at ℓ 17 because WMAP’s foreground correction
        becomes uncertain at smaller angles.
      </p>
    </div>
  );
}
type Pair = { p: Float32Array; w: Float32Array; delta: Float32Array };
export function Matched({
  cold,
  xy,
  select,
  offset,
  turn,
}: {
  cold?: boolean;
  xy: number[];
  select: (p: number[]) => void;
  offset: number;
  turn: (n: number) => void;
}) {
  const [maps, set] = useState<Pair>(),
    [failed, fail] = useState(false),
    [mode, switchMode] = useState(cold ? 4 : 0),
    [split, wipe] = useState(50);
  const left = useRef<HTMLCanvasElement>(null),
    right = useRef<HTMLCanvasElement>(null);
  const point = skyAt(xy[0], xy[1], offset)!,
    index = point.index >> 4;
  useEffect(() => {
    const ctrl = new AbortController();
    Promise.all(
      [data.maps.planck, data.maps.wmap].map((hash) =>
        read(hash, stats.total, ctrl.signal),
      ),
    )
      .then(([p, w]) => {
        if (!ctrl.signal.aborted)
          set({ p, w, delta: p.map((v, j) => v - w[j]) });
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, []);
  useEffect(() => {
    if (!maps || !left.current) return;
    renderSky(
      left.current.getContext("2d")!,
      mode === 1 ? maps.delta : maps.w,
      offset,
      mode === 1 ? 12 : 120,
      1,
      mode === 2,
      false,
      4,
    );
    if (right.current)
      renderSky(
        right.current.getContext("2d")!,
        maps.p,
        offset,
        120,
        1,
        false,
        false,
        4,
      );
  }, [maps, mode, offset]);
  function aim(x: number, y: number) {
    if (skyAt(x, y, offset)) select([x, y]);
  }
  return (
    <div className="paired">
      <div className="skyTabs">
        {[
          "Split sky",
          "Planck − WMAP",
          "Shared mask",
          "Cross-power",
          "Cold Spot",
        ].map((label, i) => (
          <button
            key={label}
            aria-pressed={mode === i}
            onClick={() => switchMode(i)}
          >
            {label}
          </button>
        ))}
      </div>
      {mode === 3 ? (
        <Power />
      ) : failed ? (
        <p role="alert">
          Missing or damaged comparison. Run npm run data:matched and reopen.
        </p>
      ) : !maps ? (
        <p role="status">Reading both missions…</p>
      ) : mode === 4 ? (
        <ColdSpot
          maps={maps}
          locate={(lon, lat) => {
            turn(lon);
            select(skyPosition(lon, lat, lon));
            switchMode(0);
          }}
        />
      ) : (
        <>
          <p>
            {mode === 0
              ? "Slide the divider across the same direction. WMAP is on the left and Planck on the right."
              : mode === 1
                ? "Red means Planck measured a warmer fluctuation. The stronger contrast reveals small differences from noise, foregrounds and processing."
                : "Blue marks directions accepted by both missions. Slate regions include the Milky Way, masked sources and excluded edge pixels."}
          </p>
          <div className="skyMap">
            <canvas
              ref={left}
              width="1280"
              height="640"
              tabIndex={0}
              aria-label="Matched temperature map"
              onPointerDown={(e) => {
                const r = e.currentTarget.getBoundingClientRect();
                aim(
                  (e.clientX - r.left) / r.width,
                  (e.clientY - r.top) / r.height,
                );
              }}
              onKeyDown={(e) => {
                const step = (
                  {
                    ArrowUp: [0, -1],
                    ArrowDown: [0, 1],
                    ArrowLeft: [-1, 0],
                    ArrowRight: [1, 0],
                  } as Record<string, number[]>
                )[e.key];
                if (step) {
                  e.preventDefault();
                  aim(xy[0] + step[0] / 256, xy[1] + step[1] / 128);
                }
              }}
            />
            {mode === 0 && (
              <>
                <canvas
                  ref={right}
                  aria-hidden="true"
                  width="1280"
                  height="640"
                  style={{
                    position: "absolute",
                    inset: 0,
                    pointerEvents: "none",
                    clipPath: `inset(0 0 0 ${split}%)`,
                  }}
                />
                <i style={{ left: split + "%" }} />
              </>
            )}
            <span style={{ left: xy[0] * 100 + "%", top: xy[1] * 100 + "%" }} />
          </div>
          {mode === 0 && (
            <label className="wipeSky">
              WMAP
              <input
                type="range"
                aria-label="Mission split"
                value={split}
                onChange={(e) => wipe(+e.target.value)}
              />
              Planck
            </label>
          )}
          <div className="skyread" aria-live="polite">
            ℓ {point.lon.toFixed(2)}° · b {point.lat.toFixed(2)}°{"　"}
            {Number.isFinite(maps.delta[index])
              ? `WMAP ${fmt(maps.w[index])}　Planck ${fmt(maps.p[index])}　Δ ${fmt(maps.delta[index])} µK`
              : "Excluded by shared mask"}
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
              />{" "}
              {+offset.toFixed(2)}°
            </label>
            {mode !== 2 && (
              <>
                <span>−{mode === 1 ? 12 : 120} µK</span>
                <div className="skygradient" />
                <span>+{mode === 1 ? 12 : 120} µK</span>
              </>
            )}
          </div>
          <form
            className="galacticJump"
            key={point.lon + "," + point.lat}
            onSubmit={(e) => {
              e.preventDefault();
              const form = new FormData(e.currentTarget);
              const lon = Number(form.get("lon")),
                lat = Number(form.get("lat"));
              const mid = Math.round(lon);
              const pos = skyPosition(lon, lat, mid);
              turn(mid);
              select(pos);
            }}
          >
            <label>
              Galactic longitude{" "}
              <input
                required
                type="number"
                name="lon"
                min="0"
                max="360"
                step="any"
                defaultValue={+point.lon.toFixed(6)}
              />
              °
            </label>
            <label>
              Latitude{" "}
              <input
                required
                type="number"
                name="lat"
                min="-89.9999"
                max="89.9999"
                step="any"
                defaultValue={+point.lat.toFixed(6)}
              />
              °
            </label>
            <button>Go to direction</button>
          </form>
          <p>
            {((100 * stats.accepted) / stats.total).toFixed(1)}% shared sky ·{" "}
            {data.fwhm}° beam · NSIDE {data.nside} · RMS difference{" "}
            {fmt(stats.rms)} µK · Pixel correlation{" "}
            {stats.correlation.toFixed(4)}
          </p>
        </>
      )}
      <details>
        <summary>How the missions were matched</summary>
        <p>
          Both maps use Galactic coordinates. We remove the monopole and dipole,
          match the beam and HEALPix pixel response, then exclude every cell
          containing a rejected sample. The Planck smoothing step uses the
          released inpainted sky. Nearby filled areas can influence retained
          pixels.
        </p>
        <p>
          The cross-spectrum reduces independent noise bias. Shared foregrounds
          and calibration effects can remain. Simulations omit those effects and
          instrument noise.
        </p>
        <a href="https://lambda.gsfc.nasa.gov/product/wmap/dr5/masks_get.html">
          WMAP KQ75 ↗
        </a>{" "}
        · <a href={data.sources["smica.fits"].url}>Planck SMICA ↗</a> ·{" "}
        <a href="https://irsa.ipac.caltech.edu/data/Planck/release_3/ancillary-data/">
          Model spectrum ↗
        </a>
      </details>
    </div>
  );
}
