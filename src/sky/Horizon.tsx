import { SurveyVolume } from "./SurveyVolume";
import { Timeline } from "./Timeline";
import { useState, useRef, useEffect, useMemo } from "react";
import type { positions } from "../atlas/quasars";
import {
  surveyRadius,
  epoch,
  today,
  hubbleMpc,
  lastScattering,
  cmb,
} from "./cosmology";
import { PC } from "../atlas/space";
import "./horizon.css";
const gly = (mpc: number) =>
  ((mpc * PC) / 1000).toLocaleString("en-US", {
    maximumFractionDigits: 2,
    minimumFractionDigits: 2,
  });
const age = (gyr: number) =>
  gyr === 0
    ? "0 years"
    : gyr < 0.001
      ? (Math.round(gyr * 1e6) * 1000).toLocaleString("en-US") + " years"
      : gyr < 1
        ? (gyr * 1e3).toFixed(1) + " million years"
        : gyr.toFixed(2) + " billion years";
const r = (mpc: number) => (mpc / today.distance) * 249;
const rings = [
  [
    "Hubble radius",
    hubbleMpc,
    "#89bdea",
    "At this distance today, expansion separates comoving observers at light speed. Light can reach us from farther away.",
  ],
  [
    "Last scattering",
    cmb.comoving,
    "#ffba70",
    "As free electrons joined atoms, the universe became transparent. The microwave sky records this early light.",
  ],
  [
    "Particle horizon",
    today.distance,
    "#d1d9ec",
    "The farthest a signal could have traveled since the beginning in this model, expressed in today’s distances.",
  ],
] as const;
export function Horizon({
  close,
  fromField,
  fromLens,
  startVolume,
  openSky,
  source,
  rows,
  missing,
}: {
  close: () => void;
  fromField?: boolean;
  fromLens?: boolean;
  startVolume?: boolean;
  openSky: (target?: import("./Microwave").Sightline) => void;
  rows?: ReturnType<typeof positions>;
  missing: boolean;
  source?: { name: string; z: number };
}) {
  const [volume, setVolume] = useState(!!startVolume),
    [visited, visit] = useState(!!startVolume),
    [target, setTarget] = useState<{ name: string; z: number }>();
  const [history, showTime] = useState(false);
  const [z, set] = useState(source?.z ?? 3);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [show, overlay] = useState(true);
  const [picked, pick] = useState<{
    id: string;
    z: number;
    ra: number;
    dec: number;
  }>();
  const points = useMemo(
    () =>
      rows?.map((q) => {
        const angle = (q.ra * Math.PI) / 180,
          rad = r(surveyRadius(q.z));
        return {
          q,
          x: 280 + Math.cos(angle) * rad,
          y: 280 - Math.sin(angle) * rad,
        };
      }),
    [rows],
  );
  useEffect(() => {
    const ctx = canvas.current?.getContext("2d");
    if (!ctx || !points) return;
    ctx.setTransform(2, 0, 0, 2, 0, 0);
    ctx.clearRect(0, 0, 560, 560);
    for (const { q, x, y } of points) {
      ctx.fillStyle =
        q.z >= 5 ? "#ffe5a2" : q.z >= 4 ? "#ff927bcd" : "#ab8bf556";
      const size = q.z >= 5 ? 2 : q.z >= 4 ? 1.25 : 0.75;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }, [points, show, history, volume]);
  const model = epoch(z),
    radius = r(model.comoving);
  return (
    <div
      className="horizon"
      role="dialog"
      aria-label="Observable universe"
      aria-modal="true"
    >
      <header>
        <div>
          <small>THE OBSERVATORY　 /　 COSMOLOGY</small>
          <h1>How far can we see?</h1>
        </div>
        <div className="viewTabs">
          <button
            aria-pressed={!history && !volume}
            onClick={() => {
              setVolume(false);
              showTime(false);
            }}
          >
            Horizon map
          </button>
          <button
            aria-pressed={volume}
            onClick={() => {
              visit(true);
              setVolume(true);
              showTime(false);
            }}
          >
            3D surveys
          </button>
          <button
            aria-pressed={history}
            onClick={() => {
              setVolume(false);
              showTime(true);
            }}
          >
            Cosmic timeline
          </button>
          <button autoFocus onClick={close}>
            ←{" "}
            {fromLens
              ? "Abell 2744"
              : fromField
                ? "Deep field"
                : "Cosmic atlas"}
          </button>
        </div>
      </header>
      {visited && (
        <div hidden={!volume}>
          <SurveyVolume
            rows={rows}
            missing={missing}
            trace={(r) => {
              setTarget(r);
              set(r.z);
              setVolume(false);
              showTime(true);
            }}
            sky={openSky}
          />
        </div>
      )}
      {volume ? null : history ? (
        <Timeline
          source={target ?? source}
          z={z}
          select={set}
          sky={() => openSky()}
        />
      ) : (
        <div className="horizonGrid">
          <div className="shells">
            <div className="horizonFigure">
              <svg
                viewBox="0 0 560 560"
                role="img"
                aria-label={
                  "A cross-section of the observable universe. Selected shell at " +
                  gly(model.comoving) +
                  " billion light-years."
                }
              >
                <defs>
                  <radialGradient id="past">
                    <stop stopColor="#0c1726" />
                    <stop offset=".9" stopColor="#112234" />
                    <stop offset="1" stopColor="#3a2e23" />
                  </radialGradient>
                </defs>
                <g transform="translate(280,280)">
                  <circle r="249" fill="url(#past)" />
                  {Array.from({ length: 120 }, (_, i) => (
                    <path
                      key={i}
                      transform={"rotate(" + i * 3 + ")"}
                      d={i % 10 ? "M0 -253v4" : "M0 -261v12"}
                      stroke="#76899b"
                    />
                  ))}
                  {rings.map(([name, d, c], i) => (
                    <circle
                      key={name}
                      r={r(d)}
                      fill="none"
                      stroke={c}
                      strokeWidth={i === 1 ? 2 : 1.5}
                      strokeDasharray={i === 0 ? "4 5" : undefined}
                    />
                  ))}
                  <circle
                    r={radius}
                    fill="#87edda"
                    fillOpacity=".045"
                    stroke="#87edda"
                    strokeWidth="2"
                  />
                  <path
                    d={"M0 0H" + radius}
                    stroke="#87edda"
                    strokeDasharray="2 4"
                  />
                  <circle cx={radius} r="5" fill="#87edda" />
                  <circle r="3" fill="white" />
                  <text y="-12">Observer</text>
                  <text y="29" className="distance">
                    {gly(model.comoving)}
                  </text>
                  <text y="47">billion light-years</text>
                </g>
              </svg>
              {show && points && (
                <canvas
                  ref={canvas}
                  width="1120"
                  height="1120"
                  aria-label="DR16Q quasars by right ascension and comoving radius"
                  onPointerDown={(event) => {
                    const rect = event.currentTarget.getBoundingClientRect();
                    const x = (560 * (event.clientX - rect.left)) / rect.width,
                      y = (560 * (event.clientY - rect.top)) / rect.height;
                    let best = 36,
                      hit;
                    for (const p of points) {
                      const d = (p.x - x) ** 2 + (p.y - y) ** 2;
                      if (d < best) {
                        best = d;
                        hit = p.q;
                      }
                    }
                    if (hit) {
                      pick(hit);
                      set(hit.z);
                    }
                  }}
                />
              )}
            </div>
            {points ? (
              <button aria-pressed={show} onClick={() => overlay(!show)}>
                {show ? "Hide" : "Show"} {points.length.toLocaleString("en-US")}{" "}
                SDSS quasars
              </button>
            ) : (
              <p>
                {missing
                  ? "Quasar layer unavailable"
                  : "Reading local DR16Q catalog…"}
              </p>
            )}
            {show && points && (
              <p>
                Pick a point to set the redshift. Angle shows right ascension
                counterclockwise from the right. Declination is collapsed. The
                ring reflects the survey cut at z = 3–7.
              </p>
            )}
            {picked && show && (
              <p className="pickedQ">
                <button onClick={() => set(picked.z)}>
                  SDSS J{picked.id} · z = {picked.z}
                </button>{" "}
                RA {picked.ra}° · Dec {picked.dec}°
              </p>
            )}
            <p>Comoving radius · linear scale · model cross-section</p>
            <p>
              Every observer has a horizon. These circles mark distances from
              us, with no physical wall or preferred center.
            </p>
          </div>
          <div className="epoch">
            <small>PAST LIGHT CONE　 /　 REDSHIFT</small>
            <div className="zline">
              <strong>z = {z.toFixed(2)}</strong>
              <span>{age(model.age)} after the Big Bang</span>
            </div>
            <input
              aria-label="Emission redshift"
              type="range"
              min={0}
              max={Math.log1p(lastScattering)}
              step="any"
              value={Math.log1p(z)}
              onChange={(e) =>
                set(Math.min(lastScattering, Math.expm1(+e.target.value)))
              }
            />
            <div className="eras">
              {(
                [
                  ["Today", 0],
                  ["z = 3", 3],
                  ["z = 7", 7],
                  ["Dark ages", 50],
                  ["Last scattering", lastScattering],
                ] as const
              ).map(([label, v]) => (
                <button
                  key={label}
                  aria-pressed={z === v}
                  onClick={() => set(v)}
                >
                  {label}
                </button>
              ))}
            </div>
            {source && (
              <button onClick={() => set(source.z)}>
                Return to {source.name} · z = {source.z}
              </button>
            )}
            <dl aria-live="polite">
              {[
                ["Light travel time", age(model.lookback)],
                ["Comoving distance", gly(model.comoving) + " Gly"],
                ["Angular diameter distance", gly(model.angular) + " Gly"],
                ["Luminosity distance", gly(model.luminosity) + " Gly"],
              ].map(([name, value]) => (
                <div key={name}>
                  <dt>{name}</dt>
                  <dd>{value}</dd>
                </div>
              ))}
            </dl>
            <p>
              Gly means billion light-years. Comoving distance uses today’s
              scale. Angular diameter distance relates size to angle. Luminosity
              distance relates emitted power to received flux.
            </p>
            <div className="ringKey">
              {rings.map(([name, d, c, note]) => (
                <div key={name}>
                  <b style={{ color: c }}>
                    ●　{name} · {gly(d)} Gly
                  </b>
                  <p>{note}</p>
                </div>
              ))}
            </div>
            <button onClick={() => openSky()}>
              Explore the microwave sky ↗
            </button>
          </div>
        </div>
      )}
      <footer>
        <a
          href="https://arxiv.org/abs/1807.06209"
          target="_blank"
          rel="noreferrer"
        >
          Planck 2018 · Table 2 ↗
        </a>
        　Flat ΛCDM approximation · H₀ 67.4 km/s/Mpc · Ωₘ 0.315 · T₀ 2.7255 K ·
        massless neutrinos · z★ 1089.92. The atlas uses H₀ 70 and Ωₘ 0.3 for
        survey comparisons. Switching models preserves measured redshifts.
      </footer>
    </div>
  );
}
