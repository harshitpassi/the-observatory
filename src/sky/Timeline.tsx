import { useEffect, useMemo, useState } from "react";
import { lastScattering, today } from "./cosmology";
import { lightPath } from "./lightPath";
import "./timeline.css";
const ages = [
  {
    title: "First nuclei",
    time: "First minutes",
    summary:
      "A hot mixture of neutrons and protons formed light nuclei. Primordial deuterium and helium abundances test the expansion and nuclear reaction model. Repeated scattering erased any direct optical view.",
    evidence: "Element abundances",
    url: "https://arxiv.org/abs/1505.01076",
    z: null,
  },
  {
    title: "Recombination",
    time: "About 380,000 years",
    summary:
      "Electrons joined nuclei to form neutral atoms. Photons could travel long distances. Their temperature pattern survives in the cosmic microwave background.",
    evidence: "Microwave background",
    url: "https://science.nasa.gov/universe/overview/",
    z: lastScattering,
  },
  {
    title: "Dark ages",
    time: "Before the first stars",
    summary:
      "Neutral gas accumulated in growing structures. This example at redshift 50 lies between last scattering and the first known galaxies. It is a model calculation, with no galaxy observation assigned to it.",
    evidence: "Initial conditions and structure growth",
    url: "https://science.nasa.gov/universe/overview/",
    z: 50,
  },
  {
    title: "Early galaxies",
    time: "Hundreds of millions of years",
    summary:
      "Light from early galaxies stretches into the infrared. The JADES spectrum of target 20128771 gives an example at redshift 13.2. Its break constrains the redshift, with grade C confidence.",
    evidence: "JWST NIRSpec · JADES DR4",
    url: "https://archive.stsci.edu/hlsp/jades",
    z: 13.2,
  },
  {
    title: "Reionization",
    time: "Within the first billion years",
    summary:
      "Ultraviolet light ionized intergalactic hydrogen unevenly. Absorption in distant spectra and scattering imprinted on the microwave background constrain the history. Redshift 7 is an example within this extended transition.",
    evidence: "Absorption and microwave scattering",
    url: "https://science.nasa.gov/universe/overview/",
    z: 7,
  },
  {
    title: "Later universe",
    time: "Billions of years",
    summary:
      "Surveys of galaxies and quasars trace structures at many epochs. Light from a source at redshift 3 records a much earlier stage of its life. A model can project its motion, but the light reaching us cannot tell us how it looks today.",
    evidence: "SDSS DR16Q quasar catalog",
    url: "https://cdsarc.cds.unistra.fr/viz-bin/cat/VII/289",
    z: 3,
  },
] as const;
const age = (gyr: number) =>
  gyr < 0.001
    ? (Math.round(gyr * 1e6) * 1000).toLocaleString("en-US") + " years"
    : gyr < 1
      ? (gyr * 1000).toFixed(1) + " Myr"
      : gyr.toFixed(2) + " Gyr";
export function Timeline({
  z,
  source,
  select,
  sky,
}: {
  z: number;
  source?: { name: string; z: number };
  select: (n: number) => void;
  sky: () => void;
}) {
  const [current, set] = useState(() => ages.findIndex((v) => v.z === z));
  const era = ages[current];
  return (
    <div className="cosmicTime">
      <p>
        Choose an era to follow light to the present. The dates describe broad
        periods. The selected redshifts are examples.
      </p>
      <div className="timeChoices">
        {ages.map((v, i) => (
          <button
            key={v.title}
            aria-pressed={i === current}
            onClick={() => {
              set(i);
              if (v.z !== null) select(v.z);
            }}
          >
            {v.title}
            <span>{v.time}</span>
          </button>
        ))}
      </div>
      {source && (
        <button
          onClick={() => {
            set(-1);
            select(source.z);
          }}
        >
          Use {source.name} · z = {source.z}
        </button>
      )}
      {era && (
        <div className="evidence">
          <p>{era.summary}</p>
          <a href={era.url} target="_blank" rel="noreferrer">
            {era.evidence} ↗
          </a>
          {era.z === lastScattering && (
            <button onClick={sky}>View WMAP ↗</button>
          )}
        </div>
      )}
      {current === 0 ? (
        <div className="opaque">
          <small>BEFORE LAST SCATTERING</small>
          <h2>There is no clear path for light from this era.</h2>
          <p>
            Photons scattered repeatedly from free electrons. The earliest
            direct view here is the microwave sky. Earlier conditions are
            reconstructed from later evidence.
          </p>
          <button
            onClick={() => {
              set(1);
              select(lastScattering);
            }}
          >
            Start at last scattering
          </button>
        </div>
      ) : z === 0 ? (
        <p>
          At redshift zero the light path has zero length. Select an earlier
          epoch above.
        </p>
      ) : (
        <Flight key={z} z={z} />
      )}
    </div>
  );
}
function Flight({ z }: { z: number }) {
  const path = useMemo(() => lightPath(z), [z]),
    last = path.length - 1;
  const [index, seek] = useState(0),
    [playing, play] = useState(false);
  const from = path[0],
    now = path[index],
    end = path[last];
  const [log, scale] = useState(z > 25);
  const coordinate = (age: number) => (log ? Math.log(age) : age);
  const start = coordinate(from.age),
    extent = coordinate(today.age) - start;
  const x = (t: number) => 64 + (860 * (coordinate(t) - start)) / extent,
    y = (d: number) => 246 - (220 * d) / end.source;
  const nearest = (fraction: number) => {
    const value = start + fraction * extent;
    return path.reduce(
      (best, p, i) =>
        Math.abs(coordinate(p.age) - value) <
        Math.abs(coordinate(path[best].age) - value)
          ? i
          : best,
      0,
    );
  };
  useEffect(() => {
    if (!playing) return;
    let id = 0;
    const begin = performance.now(),
      initial = (coordinate(now.age) - start) / extent;
    const step = (time: number) => {
      const f = Math.min(1, initial + (time - begin) / 14000);
      seek(nearest(f));
      if (f === 1) play(false);
      else id = requestAnimationFrame(step);
    };
    id = requestAnimationFrame(step);
    return () => cancelAnimationFrame(id);
  }, [playing, log, path]);
  const ticks = Array.from({ length: 6 }, (_, i) =>
    log ? Math.exp(start + (extent * i) / 5) : start + (extent * i) / 5,
  );
  return (
    <div className="flight">
      <div className="timeHeading">
        <div>
          <small>
            EMISSION AT z = {Number(z.toFixed(5))}　 /　 PROPER DISTANCE
          </small>
          <h2>Following the light to us</h2>
        </div>
        <label>
          Time axis
          <select
            value={log ? "log" : "linear"}
            onChange={(e) => {
              play(false);
              scale(e.target.value === "log");
            }}
          >
            <option value="linear">Linear</option>
            <option value="log">Logarithmic</option>
          </select>
        </label>
      </div>
      <svg
        viewBox="0 0 960 285"
        aria-label="Proper distance to the photon and its source versus cosmic age"
        role="img"
        onPointerDown={(e) => {
          const m = e.currentTarget.getScreenCTM();
          if (!m) return;
          const u = new DOMPoint(e.clientX, e.clientY).matrixTransform(
            m.inverse(),
          ).x;
          play(false);
          seek(nearest(Math.min(1, Math.max(0, (u - 64) / 860))));
        }}
      >
        {[0, 0.25, 0.5, 0.75, 1].map((f) => (
          <g key={f}>
            <path d={"M64 " + y(end.source * f) + "H924"} stroke="#203340" />
            <text x="54" y={y(end.source * f) + 4} textAnchor="end">
              {Number((end.source * f).toPrecision(3))}
            </text>
          </g>
        ))}
        {ticks.map((t, i) => (
          <text
            x={x(t)}
            y="271"
            textAnchor={i === 0 ? "start" : i === 5 ? "end" : "middle"}
            key={i}
          >
            {age(t)}
          </text>
        ))}
        <text x="9" y="12">
          Gly
        </text>
        {(["source", "photon"] as const).map((k, i) => (
          <g key={k} stroke={i ? "#7debda" : "#ffc27f"}>
            <polyline
              fill="none"
              strokeWidth="2"
              points={path.map((p) => x(p.age) + "," + y(p[k])).join(" ")}
            />
            <circle
              cx={x(now.age)}
              cy={y(now[k])}
              r="5"
              fill={i ? "#7debda" : "#ffc27f"}
            />
          </g>
        ))}
        <path
          d={"M" + x(now.age) + " 16V246"}
          stroke="#fff"
          strokeDasharray="2 5"
          opacity=".6"
        />
      </svg>
      <div className="playTime">
        <button
          onClick={() => {
            if (index === last) seek(0);
            play(!playing);
          }}
        >
          {playing ? "Pause" : "Play light path"}
        </button>
        <input
          aria-label="Photon journey"
          type="range"
          min="0"
          max="10000"
          value={Math.round(((coordinate(now.age) - start) / extent) * 10000)}
          onChange={(e) => {
            play(false);
            seek(nearest(+e.target.value / 10000));
          }}
        />
        <button
          onClick={() => {
            play(false);
            seek(last);
          }}
        >
          Arrive today
        </button>
      </div>
      <div className="timeNumbers">
        <div>
          Cosmic age<b>{age(now.age)}</b>
        </div>
        <div>
          Photon distance
          <b style={{ color: "#7debda" }}>{now.photon.toFixed(3)} Gly</b>
        </div>
        <div>
          Source distance
          <b style={{ color: "#ffc27f" }}>{now.source.toFixed(3)} Gly</b>
        </div>
        <div>
          Wavelength stretch<b>{now.stretch.toFixed(3)}×</b>
        </div>
      </div>
      <p>
        Distances are measured from us at each cosmic age. Expansion can
        initially increase the distance to incoming light. The photon still
        travels locally at light speed. The orange curve assumes the emitter
        moves with the expansion. For the microwave sky this follows the
        emitting region of gas.
      </p>
    </div>
  );
}
