import stacks from "../../reports/void-stacks.json";
import { useMemo, useState } from "react";
import { profile, probes, type Tracers, type Tracer } from "./voidProfile";
import type { Method, VoidRow, Voids } from "./voids";
import report from "../../reports/tracers.json";
type Props = {
  method: Method;
  edges: boolean;
  data: Voids;
  row: VoidRow;
  catalog: Tracers;
  galaxy: Tracer;
  pick: (g: Tracer) => void;
  follow: (method: Method, row: VoidRow) => void;
};
export function TracerPanel({
  method,
  edges,
  row,
  data,
  catalog,
  galaxy: g,
  pick,
  follow,
}: Props) {
  const [stack, combine] = useState(false);
  const group =
    stacks.stacks[
      `${method}-${edges ? "all" : "interior"}` as keyof typeof stacks.stacks
    ];
  const single = useMemo(
    () => profile(data, row, catalog.rows),
    [data, row, catalog],
  );
  const bins = stack ? group.bins : single;
  const [index, set] = useState(3),
    [id, find] = useState("");
  const b = bins[index];
  const limit = Math.max(
    2,
    ...bins.map((v) => Math.ceil(v.interval?.[1] ?? v.raw ?? 0)),
  );
  const y = (n: number) => 170 - (140 * n) / limit;
  const ids = catalog.zones[g[1]];
  const found = id.trim() && catalog.rows.find((r) => r[0] === Number(id));
  const link = (method: "VIDE" | "REVOLVER", i: number, desc: string) =>
    i < 0 ? (
      <span>{desc} · none</span>
    ) : (
      <button onClick={() => follow(method, data[method][i])}>
        {desc} · row {i + 1} ↗
      </button>
    );
  return (
    <div className="tracerPanel">
      <h2>Galaxy density</h2>
      <div className="zoneLinks">
        <button aria-pressed={!stack} onClick={() => combine(false)}>
          Selected void
        </button>
        <button aria-pressed={stack} onClick={() => combine(true)}>
          Stack {group.centers.toLocaleString("en-US")} centers
        </button>
      </div>
      {stack && (
        <p>
          Stacking adds counts and covered volumes for{" "}
          {edges ? "all" : "interior"} {method} centers. A galaxy may contribute
          to multiple shells around different centers.
        </p>
      )}
      <p>
        Each shell spans ¼ of the effective radius. A value of 1 is the survey
        mean. Choose a shell to inspect the count and coverage.
      </p>
      <div className="densityKey">
        <span>● Mask corrected</span>
        <span>○ Full shell</span>
        <span>▰ Survey coverage</span>
      </div>
      <svg
        viewBox="0 0 600 225"
        role="img"
        aria-label="Galaxy density in twelve spherical shells, relative to the survey mean"
      >
        <rect
          x={42 + index * 45}
          y="16"
          width="45"
          height="177"
          fill="#183444"
        />
        {[0, 1, limit].map((n) => (
          <g key={n}>
            <text x="30" y={y(n) + 4} textAnchor="end">
              {n}
            </text>
            <path
              stroke={n === 1 ? "#97aabd" : "#354557"}
              strokeDasharray={n === 1 ? "5 4" : "none"}
              d={"M42 " + y(n) + "h540"}
            />
          </g>
        ))}
        {bins.map((v, i) => {
          const x = 64.5 + 45 * i;
          return (
            <g key={i} onClick={() => set(i)} style={{ cursor: "pointer" }}>
              <rect
                x={x - 21}
                y={194 - 15 * v.fraction}
                width="42"
                height={15 * v.fraction}
                fill="#52769e"
              />
              {v.raw !== null && (
                <circle
                  cx={x - 4}
                  cy={y(v.raw)}
                  r="4"
                  fill="none"
                  stroke="#f7b472"
                  strokeWidth="2"
                />
              )}
              {v.interval && v.ratio !== null ? (
                <>
                  <path
                    stroke="#8dead1"
                    d={
                      "M" +
                      (x + 4) +
                      " " +
                      y(v.interval[0]) +
                      "V" +
                      y(v.interval[1])
                    }
                  />
                  <circle cx={x + 4} cy={y(v.ratio)} r="4" fill="#8dead1" />
                </>
              ) : (
                <text x={x} y="155">
                  ×
                </text>
              )}
              <rect x={x - 22.5} width="45" height="196" fill="transparent" />
            </g>
          );
        })}
        {[0, 1, 2, 3].map((n) => (
          <text key={n} x={42 + n * 180} y="215" textAnchor="middle">
            {n} Rₑ
          </text>
        ))}
      </svg>
      <label>
        Shell {(index / 4).toFixed(2)}–{((index + 1) / 4).toFixed(2)} Rₑ
        <input
          type="range"
          aria-label="Density shell"
          min="0"
          max="11"
          value={index}
          onChange={(e) => set(+e.target.value)}
        />
      </label>
      <output className="shellResult">
        {b.count.toLocaleString("en-US")}{" "}
        {stack ? "galaxy–center pairs" : "galaxies"} ·{" "}
        {(100 * b.fraction).toFixed(1)}% covered · {b.expected.toFixed(1)}{" "}
        expected at mean density
      </output>
      <p>
        Full shell {b.raw?.toFixed(2)} ·{" "}
        {b.interval && b.ratio !== null
          ? "Corrected " +
            b.ratio.toFixed(2) +
            (stack ? " (68% bootstrap interval " : " (68% score interval ") +
            b.interval[0].toFixed(2) +
            "–" +
            b.interval[1].toFixed(2) +
            ")"
          : "Correction withheld below 20% coverage"}
      </p>
      <details>
        <summary>How the survey mask changes the result</summary>
        <p>
          {stack
            ? "Each shell uses 2,048 scrambled Sobol points. Intervals use 512 resamples of the centers. Overlapping regions can make these intervals too narrow."
            : "Each shell uses " +
              probes.toLocaleString("en-US") +
              " repeatable random points. Intervals describe counting noise only."}{" "}
          The corrected estimate divides the count by the expected number inside
          the VoidFinder mask. The orange estimate uses the whole shell,
          including gaps. The 20% threshold is a display choice. Clustering,
          selection effects and mask uncertainty can widen the intervals.
        </p>
        <p>
          Mean density uses {report.inside.toLocaleString("en-US")} of 194,125
          volume-limited galaxies inside this mask. All have equal weight.
          Distances use NSA redshift, Ωₘ = 0.315 and flat ΛCDM. This estimates
          galaxy density in redshift space. The survey cannot directly measure
          dark matter here. One galaxy lies just beyond the radial cutoff in
          this distance model.
        </p>
      </details>
      <h2>Follow a galaxy across definitions</h2>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (found) pick(found);
        }}
      >
        <input
          aria-label="NASA-Sloan Atlas ID"
          placeholder="NSAID · try 93"
          value={id}
          onChange={(e) => find(e.target.value)}
        />
        <button disabled={!found}>Locate galaxy</button>
      </form>
      {id && !found && <p>No matching ID in the volume-limited sample.</p>}
      <p>
        NSAID {g[0]} · RA {g[4].toFixed(4)}° · Dec {g[5].toFixed(4)}° · z{" "}
        {g[6].toFixed(5)}
      </p>
      <p>
        Zone {g[1]} · {g[2]} cell steps to zone edge ·{" "}
        {g[3] ? "Survey boundary cell" : "Interior cell"} ·{" "}
        {g[10] ? "Inside" : "Outside"} VoidFinder mask
      </p>
      <div className="zoneLinks">
        {link("VIDE", ids[0], ids[0] !== ids[1] ? "Smallest VIDE" : "VIDE")}
        {ids[1] !== ids[0] && link("VIDE", ids[1], "Largest VIDE")}
        {link("REVOLVER", ids[2], "REVOLVER")}
      </div>
      <p>
        These are published zone assignments. The diagram uses one-based row
        numbers. Following a link centers that void and includes boundary
        records.
      </p>
      <a
        href="https://www.sdss4.org/dr17/manga/manga-target-selection/nsa/"
        target="_blank"
        rel="noreferrer"
      >
        NASA-Sloan Atlas v1_0_1 ↗
      </a>
    </div>
  );
}
