import { useState, useMemo, useEffect, useRef } from "react";
import { coldSpot, radialProfile } from "./profile";
import { renderSky, patchAt } from "./healpix";
const rad = Math.PI / 180;
const radiusAt = (deg: number) =>
  (50 * Math.tan(deg * rad)) / Math.tan(22 * rad);
export function ColdSpot({
  maps,
  locate,
}: {
  locate: (lon: number, lat: number) => void;
  maps: { p: Float32Array; w: Float32Array };
}) {
  const [radius, pick] = useState(5),
    [mission, choose] = useState<"p" | "w">("p");
  const [opposite, flip] = useState(false);
  const { lon, lat } = opposite ? { lon: 29, lat: 57 } : coldSpot;
  const profile = useMemo(
    () => radialProfile(maps.p, maps.w, lon, lat),
    [maps, lon, lat],
  );
  const row = profile[radius - 1];
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const side = 501;
    const image = new Float32Array(side * side);
    for (let k = 0; k < image.length; k++) {
      const point = patchAt(
        lon,
        lat,
        ((k % side) + 0.5) / side,
        (Math.floor(k / side) + 0.5) / side,
        22,
      );
      image[k] = maps[mission][point.index >> 8];
    }
    renderSky(canvas.current!.getContext("2d")!, image, 0, 140, 1, false, true);
  }, [maps, lon, lat, mission]);
  const limit = Math.max(
    50,
    Math.ceil(
      Math.max(
        ...profile
          .flatMap((r) => [Math.abs(r.p), Math.abs(r.w)])
          .filter(Number.isFinite),
      ) / 25,
    ) * 25,
  );
  const x = (r: number) => 54 + 23 * (r - 1),
    y = (v: number) => 137 - (v / limit) * 108;
  return (
    <div className="coldSpot">
      <div className="skyTabs">
        <button aria-pressed={!opposite} onClick={() => flip(false)}>
          Eridanus direction
        </button>
        <button aria-pressed={opposite} onClick={() => flip(true)}>
          Opposite direction
        </button>
        <button aria-pressed={mission === "p"} onClick={() => choose("p")}>
          Planck
        </button>
        <button aria-pressed={mission === "w"} onClick={() => choose("w")}>
          WMAP
        </button>
        <button onClick={() => locate(lon, lat)}>Locate on whole sky ↗</button>
      </div>
      <div className="coldGrid">
        <div>
          <div className="coldImage">
            <canvas
              ref={canvas}
              width={501}
              height={501}
              aria-label="Matched microwave field with aperture"
              onPointerDown={(e) => {
                const b = e.currentTarget.getBoundingClientRect();
                const t = Math.hypot(
                  (e.clientX - b.left) / b.width - 0.5,
                  (e.clientY - b.top) / b.height - 0.5,
                );
                pick(
                  Math.max(
                    1,
                    Math.min(
                      20,
                      Math.round(Math.atan(t * 2 * Math.tan(22 * rad)) / rad),
                    ),
                  ),
                );
              }}
            />
            <div style={{ width: 2 * radiusAt(radius) + "%" }} />
          </div>
          <div className="skycontrols">
            <span>−140 µK</span>
            <div className="skygradient" />
            <span>+140 µK</span>
          </div>
          <p>
            ℓ {lon}° · b {lat}° · 44° field · 5° beam
          </p>
        </div>
        <div>
          <h2>Mean temperature inside the circle</h2>
          <svg
            viewBox="0 0 520 300"
            aria-label="Cumulative temperature fluctuation in microkelvin by angular radius"
            role="img"
          >
            <text x="54" y="17">
              ΔT (µK)
            </text>
            {[-limit, -limit / 2, 0, limit / 2, limit].map((v) => (
              <g key={v}>
                <path
                  d={`M54 ${y(v)}H491`}
                  stroke={v === 0 ? "#728797" : "#25313c"}
                />
                <text x="46" y={y(v) + 4} textAnchor="end">
                  {v}
                </text>
              </g>
            ))}
            {[1, 5, 10, 15, 20].map((r) => (
              <text key={r} x={x(r)} textAnchor="middle" y="264">
                {r}°
              </text>
            ))}
            <text x="272" y="291" textAnchor="middle">
              Aperture radius
            </text>
            <path
              d={`M${x(radius)} 29V245`}
              stroke="#ced6de"
              strokeDasharray="3 5"
            />
            {(["p", "w"] as const).map((m) => (
              <g key={m} stroke={m === "p" ? "#8ad6ff" : "#ffb870"} fill="none">
                <polyline
                  strokeWidth="2"
                  strokeDasharray={m === "w" ? "6 4" : undefined}
                  points={profile
                    .filter((r) => r.count)
                    .map((r) => x(r.radius) + "," + y(r[m]))
                    .join(" ")}
                />
                {row.count > 0 && (
                  <circle cx={x(radius)} cy={y(row[m])} r="4" fill="#030609" />
                )}
              </g>
            ))}
          </svg>
          <input
            aria-label="Aperture radius"
            type="range"
            min={1}
            max={20}
            value={radius}
            onChange={(e) => pick(+e.target.value)}
          />
          <div className="skyread" aria-live="polite">
            {radius}°{"　"}
            {row.count ? (
              <>
                <b>Planck {row.p.toFixed(2)}</b>　WMAP {row.w.toFixed(2)} µK
              </>
            ) : (
              "No shared pixels"
            )}
          </div>
          <p>
            {row.count} of {row.total} pixel centers retained. Each radius
            includes all smaller circles. Neighboring pixels share the same
            smoothing beam.
          </p>
        </div>
      </div>
      <p>
        The Eridanus underdensity lies along the Cold Spot sightline. The
        microwave background originated much earlier and farther away. Alignment
        alone cannot establish a cause. The opposite field is one comparison,
        too little to measure statistical significance.
      </p>
      <a
        href="https://academic.oup.com/mnras/article/510/1/216/6468992"
        target="_blank"
        rel="noreferrer"
      >
        Dark Energy Survey · Eridanus and the Cold Spot ↗
      </a>
    </div>
  );
}
