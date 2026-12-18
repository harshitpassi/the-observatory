import { useMemo, useState } from "react";
import { type VoidRow, type Voids } from "./voids";
import { profile, type Tracers } from "./voidProfile";
import { bootes } from "./namedVoids";
export function DensityComparison({
  nearby,
  catalog,
  data,
  bins,
}: {
  nearby: VoidRow[];
  catalog: Tracers;
  data: Voids;
  bins: ReturnType<typeof profile>;
}) {
  const [index, inspect] = useState(3),
    [fit, choose] = useState(0);
  const v = nearby[fit],
    other = useMemo(() => profile(data, v, catalog.rows), [data, v, catalog]);
  const names = nearby.map(
    (r, i) => ["VoidFinder #", "VIDE row ", "REVOLVER row "][i] + r.id,
  );
  const max = Math.max(
    2,
    Math.ceil(
      Math.max(...[...bins, ...other].map((b) => b.interval?.[1] ?? 0)) * 2,
    ) / 2,
  );
  const y = (value: number) => 252 - (218 * value) / max;
  return (
    <div className="fitCompare">
      <h3>How the choice of center changes the profile</h3>
      <p>
        Compare the historical Boötes sphere with a nearby catalog fit. Each
        profile uses its own center and radius. The samples overlap.
      </p>
      <div className="mapTabs">
        {names.map((n, i) => (
          <button key={n} aria-pressed={fit === i} onClick={() => choose(i)}>
            {n}
          </button>
        ))}
      </div>
      <svg
        viewBox="0 0 600 298"
        role="img"
        aria-label="Density by normalized distance for the Boötes sphere and a nearby catalog fit"
      >
        <rect
          x={42 + index * 45}
          width="45"
          y="23"
          height="229"
          fill="#182f42"
        />
        {[0, 1, max].map((n) => (
          <g key={n}>
            <path
              stroke="#59758c"
              strokeDasharray={n === 1 ? "5 4" : "none"}
              d={"M42 " + y(n) + "h540"}
            />
            <text x="31" y={y(n) + 5} textAnchor="end">
              {n}
            </text>
          </g>
        ))}
        <path stroke="#90a8b9" d="M222 23V252" strokeDasharray="4 4" />
        {[0, 1, 2, 3].map((n) => (
          <text key={n} x={42 + n * 180} y="276" textAnchor="middle">
            {n} R
          </text>
        ))}
        {[bins, other].map((series, k) =>
          series.map((b, i) => {
            const x = 42 + 45 * (i + 0.5) + (k ? 5 : -5),
              color = k ? "#ffbd74" : "#82e8d5";
            return b.interval && b.ratio !== null ? (
              <g key={i}>
                <path
                  stroke={color}
                  strokeWidth="1.8"
                  d={"M" + x + " " + y(b.interval[0]) + "V" + y(b.interval[1])}
                />
                <circle cx={x} cy={y(b.ratio)} r={4} fill={color} />
              </g>
            ) : null;
          }),
        )}
        {bins.map((_, i) => (
          <rect
            key={i}
            x={42 + 45 * i}
            y="23"
            width="45"
            height="229"
            fill="transparent"
            style={{ cursor: "pointer" }}
            onClick={() => inspect(i)}
          />
        ))}
      </svg>
      <label>
        Shell {(index / 4).toFixed(2)}–{((index + 1) / 4).toFixed(2)} R
        <input
          aria-label="Comparison shell"
          type="range"
          min="0"
          max="11"
          value={index}
          onChange={(e) => inspect(+e.target.value)}
        />
      </label>
      {[bins, other].map((series, k) => {
        const b = series[index],
          r = k ? v.re : bootes.re;
        return (
          <div key={k} className="fitResult">
            <b style={{ color: k ? "#ffbd74" : "#82e8d5" }}>
              {k ? names[fit] : "Boötes · 1987"} ·{" "}
              {b.ratio !== null
                ? b.ratio.toFixed(2) + " × mean"
                : "Coverage too low"}
            </b>
            <p>
              {((r * index) / 4).toFixed(1)}–
              {((r * (index + 1)) / 4).toFixed(1)} h⁻¹ Mpc · {b.count} galaxies
              · {(b.fraction * 100).toFixed(1)}% covered
              {b.interval &&
                " · 68% interval " +
                  b.interval.map((n) => n.toFixed(2)).join("–")}
            </p>
          </div>
        );
      })}
      <p>
        Vertical bars show Poisson score intervals for counting noise. Shell
        coverage uses 8,192 uniform volume samples. Estimates below 20% coverage
        are withheld. VIDE and REVOLVER may report the same center and radius.
      </p>
    </div>
  );
}
