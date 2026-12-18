import { useState } from "react";
import spectra from "../../reports/planck-spectra.json";
const keys = ["TT", "TE", "EE"] as const;
const descriptions = {
  TT: "Temperature peaks trace sound waves in the hot plasma before atoms formed. The largest peak spans roughly a degree on the sky.",
  TE: "Temperature and E-mode polarization can vary together or in opposite directions. Negative values indicate anticorrelation.",
  EE: "E modes describe a pattern of linear polarization produced by scattering. These measurements become noisier toward smaller angles.",
};
export function Spectra() {
  const [mode, change] = useState<(typeof keys)[number]>("TT");
  const [index, select] = useState(6);
  const [residual, toggle] = useState(false);
  const { bins, url } = spectra[mode];
  const value = (row: number[]) => row[1] - (residual ? row[4] : 0);
  const high = Math.max(0, ...bins.map((d) => value(d) + d[3])),
    low = Math.min(0, ...bins.map((d) => value(d) - d[2]));
  const bottom = residual ? -Math.max(high, -low) : low,
    top = residual ? -bottom : high;
  const x = (l: number) => 74 + (l / (mode === "TT" ? 2500 : 2000)) * 862;
  const y = (n: number) => 345 - (305 * (n - bottom)) / (top - bottom);
  const row = bins[index];
  const fmt = (n: number) =>
    n.toLocaleString("en-US", { maximumFractionDigits: mode === "TT" ? 1 : 3 });
  return (
    <div role="region" className="spectra" aria-label="Planck angular power">
      <div className="skyTabs">
        {keys.map((key, i) => (
          <button
            key={key}
            aria-pressed={mode === key}
            onClick={() => {
              change(key);
              select(Math.min(index, spectra[key].bins.length - 1));
            }}
          >
            {
              [
                "Temperature · TT",
                "Cross-correlation · TE",
                "Polarization · EE",
              ][i]
            }
          </button>
        ))}
        <label>
          <input
            type="checkbox"
            checked={residual}
            onChange={(e) => toggle(e.target.checked)}
          />{" "}
          Subtract fit
        </label>
      </div>
      <p>{descriptions[mode]}</p>
      <svg
        viewBox="0 0 970 400"
        role="img"
        aria-label={
          mode +
          " measured angular power with published error bars and binned model"
        }
        onPointerDown={(e) => {
          const box = e.currentTarget.getBoundingClientRect(),
            pos = (970 * (e.clientX - box.left)) / box.width;
          select(
            bins.reduce(
              (best, r, i) =>
                Math.abs(x(r[0]) - pos) < Math.abs(x(bins[best][0]) - pos)
                  ? i
                  : best,
              0,
            ),
          );
        }}
      >
        <text x="74" y="19">
          {residual ? "Measured − fit" : "Dℓ"} (µK²)
        </text>
        <text x="936" y="19" textAnchor="end">
          Smaller angles →
        </text>
        {Array.from({ length: 6 }, (_, i) => {
          const v = bottom + ((top - bottom) * i) / 5;
          return (
            <g key={i}>
              <path d={`M74 ${y(v)} H936`} stroke="#22303c" />
              <text x={65} y={y(v) + 5} textAnchor="end">
                {Number(v.toPrecision(3))}
              </text>
            </g>
          );
        })}
        {[0, 500, 1000, 1500, 2000, 2500]
          .filter((n) => x(n) <= 936)
          .map((n) => (
            <text x={x(n)} key={n} y={366} textAnchor="middle">
              {n}
            </text>
          ))}
        <text x={505} y={393} textAnchor="middle">
          Angular multipole ℓ
        </text>
        <path d={`M74 ${y(0)} H936`} stroke="#788394" />
        <path
          d={`M${x(row[0])} 36 V345`}
          stroke="#f5d292"
          strokeDasharray="3 4"
        />
        <polyline
          fill="none"
          stroke="#ffb360"
          strokeWidth={2}
          points={bins
            .map((d) => [x(d[0]), y(residual ? 0 : d[4])].join(","))
            .join(" ")}
        />
        {bins.map((d, i) => (
          <g key={i} transform={`translate(${x(d[0])} 0)`}>
            <path
              stroke="#86c9ed"
              d={`M0 ${y(value(d) - d[2])} V${y(value(d) + d[3])}`}
            />
            <circle
              cy={y(value(d))}
              r={i === index ? 5 : 2.6}
              fill={i === index ? "#fff" : "#88d1fc"}
            />
          </g>
        ))}
      </svg>
      <input
        aria-label="Planck multipole bin"
        type="range"
        min={0}
        max={bins.length - 1}
        value={index}
        onChange={(e) => select(+e.target.value)}
      />
      <div className="skyread" aria-live="polite">
        ℓ {row[0].toFixed(1)} · ≈ {(180 / row[0]).toFixed(3)}°　
        <span>
          Measured {fmt(row[1])} −{fmt(row[2])} / +{fmt(row[3])}
        </span>
        　Fit {fmt(row[4])}　Δ {fmt(row[1] - row[4])} µK²
      </div>
      <p>
        Blue points show Planck’s binned power and published uncertainties. The
        amber line joins the fit in those same bins. The angular size is an
        estimate from 180° / ℓ. Neighboring bins can be correlated.
      </p>
      <a href={url} target="_blank" rel="noreferrer">
        ESA Planck · {bins.length} {mode} bins via NASA/IPAC IRSA ↗
      </a>
    </div>
  );
}
