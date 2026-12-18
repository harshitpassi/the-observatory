import { useEffect, useMemo, useRef, useState } from "react";
import {
  type Cloud,
  localClouds,
  narrowCloud,
  quasarCloud,
  desShell,
  skyData,
  skyLookup,
  layers,
} from "./volumeData";
import {
  dimension,
  home,
  paint,
  nearest,
  project,
  skyCanvas,
  type Selection,
  type View,
} from "./volumeDraw";
import {
  cmb,
  epoch,
  hubbleMpc,
  today,
  emissionAtRadius,
  lastScattering,
} from "./cosmology";
import { direction, PC } from "../atlas/space";
import type { positions } from "../atlas/quasars";
import { bounds } from "../atlas/desProfile";
import "./volume.css";
type Props = {
  rows?: ReturnType<typeof positions>;
  missing: boolean;
  trace: (s: { name: string; z: number }) => void;
  sky: (target?: import("./Microwave").Sightline) => void;
};
const minRedshift = Math.log1p(emissionAtRadius(100)!.z);
const count = (n: number) => n.toLocaleString("en-US");
const distance = (n: number) =>
  Math.abs(n) < 300
    ? Math.round(n * PC) + " Mly"
    : ((n * PC) / 1000).toFixed(2) + " Gly";
const limit = (x: number, lo: number, hi: number) =>
  Math.max(lo, Math.min(hi, x));
const marked = (r: Selection) =>
  layers[r.layer].name + " " + (r.layer === 3 ? "J" : "") + r.id;
export function SurveyVolume({ rows, missing, trace, sky }: Props) {
  const [view, set] = useState<View>(home),
    [base, add] = useState<Cloud[]>([]),
    [errors, error] = useState<number[]>([]);
  const [shell, choose] = useState(-1),
    [des, store] = useState<Cloud[]>([]),
    [failed, fail] = useState(false);
  const [picked, pick] = useState<Selection>(),
    [counts, setCounts] = useState<number[]>(layers.map(() => 0));
  const [mission, select] = useState<"planck" | "wmap" | "off">("planck"),
    [map, source] = useState<Float32Array>(),
    [bad, flag] = useState(false);
  const [preview, rememberPreview] = useState<Cloud>();
  const [dragging, drag] = useState(false);
  const ref = useRef<HTMLCanvasElement>(null),
    pointer = useRef<{
      x: number;
      y: number;
      yaw: number;
      pitch: number;
      moved: boolean;
    } | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    function load(task: Promise<Cloud[]>, ids: number[]) {
      task
        .then((v) => {
          if (!ctrl.signal.aborted) add((b) => [...b, ...v]);
        })
        .catch(() => {
          if (!ctrl.signal.aborted) error((e) => [...e, ...ids]);
        });
    }
    load(localClouds(ctrl.signal), [0, 1]);
    for (const i of [4, 5] as const)
      load(
        narrowCloud(i, ctrl.signal).then((c) => [c]),
        [i],
      );
    return () => ctrl.abort();
  }, []);
  useEffect(() => {
    const ctrl = new AbortController();
    store([]);
    fail(false);
    async function stream() {
      const all: Cloud[] = [];
      for (const index of shell === -2
        ? Array.from({ length: 30 }, (_, i) => i)
        : [shell]) {
        const slice = await desShell(index, ctrl.signal);
        if (ctrl.signal.aborted) return;
        if (index === -1) rememberPreview(slice);
        all.push(slice);
        if (all.length % 5 === 0 || shell !== -2) store([...all]);
      }
    }
    stream().catch(() => {
      if (!ctrl.signal.aborted) {
        store([]);
        fail(true);
      }
    });
    return () => ctrl.abort();
  }, [shell]);
  useEffect(() => {
    source(undefined);
    flag(false);
    if (mission === "off") return;
    const ctrl = new AbortController();
    skyData(mission, ctrl.signal)
      .then((data) => {
        if (!ctrl.signal.aborted) source(data);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) flag(true);
      });
    return () => ctrl.abort();
  }, [mission]);
  const quasars = useMemo(() => (rows ? [quasarCloud(rows)] : []), [rows]);
  const clouds = useMemo(
    () => [...base, ...des, ...quasars].sort((a, b) => a.layer - b.layer),
    [base, des, quasars],
  );
  const rim = useMemo(() => emissionAtRadius(view.radius), [view.radius]);
  const quick =
    dragging && shell === -2 && des.length === 30 && view.show[2] && preview;
  const drawing = useMemo(
    () =>
      quick
        ? [...clouds.filter((c) => c.layer !== 2), quick].sort(
            (a, b) => a.layer - b.layer,
          )
        : clouds,
    [clouds, quick],
  );
  const full = view.radius >= cmb.comoving;
  const backdrop = useMemo(
    () =>
      map && full
        ? skyCanvas(map, view.yaw, view.pitch, dragging ? 220 : 640)
        : undefined,
    [map, full, view.yaw, view.pitch, dragging],
  );
  useEffect(() => {
    const frame = requestAnimationFrame(() => {
      const context = ref.current?.getContext("2d", {
        willReadFrequently: true,
      });
      if (context) setCounts(paint(context, drawing, view, backdrop, picked));
    });
    return () => cancelAnimationFrame(frame);
  }, [drawing, view, backdrop, picked]);
  function update(changes: Partial<View>) {
    set((v) => ({ ...v, ...changes }));
  }
  function rotate(yaw: number, pitch: number) {
    update({
      yaw: ((((yaw + 540) % 360) + 360) % 360) - 180,
      pitch: limit(pitch, -90, 90),
    });
  }
  function highlight(row: Selection) {
    pick(row);
    update({
      show: view.show.map((s, i) => s || i === row.layer),
      offset: 0,
      half: 1,
      radius: today.distance,
      yaw: row.ra - 90,
      pitch: 20,
    });
  }
  const epochData = picked && epoch(picked.z);
  const lookup = picked && skyLookup(direction(picked.ra, picked.dec));
  const visible =
    picked && project(view, picked).inside && view.show[picked.layer];
  const early = clouds.find((c) => c.layer === 5);
  return (
    <div className="volumeGrid">
      <div className="volumeScene">
        <canvas
          width={dimension}
          height={dimension}
          ref={ref}
          tabIndex={0}
          aria-label="Rotatable survey volume"
          onPointerDown={(e) => {
            e.currentTarget.setPointerCapture(e.pointerId);
            pointer.current = {
              x: e.clientX,
              y: e.clientY,
              yaw: view.yaw,
              pitch: view.pitch,
              moved: false,
            };
          }}
          onPointerMove={(e) => {
            const p = pointer.current;
            if (!p) return;
            const dx = e.clientX - p.x,
              dy = e.clientY - p.y;
            if (!p.moved && Math.hypot(dx, dy) < 4) return;
            p.moved = true;
            drag(true);
            const factor = 200 / e.currentTarget.clientWidth;
            rotate(p.yaw - dx * factor, p.pitch + dy * factor);
          }}
          onPointerCancel={() => {
            pointer.current = null;
            drag(false);
          }}
          onPointerUp={(e) => {
            const p = pointer.current;
            pointer.current = null;
            drag(false);
            if (p && !p.moved) {
              const rect = e.currentTarget.getBoundingClientRect();
              pick(
                nearest(
                  clouds,
                  view,
                  ((e.clientX - rect.left) * dimension) / rect.width,
                  ((e.clientY - rect.top) * dimension) / rect.height,
                ),
              );
            }
          }}
          onKeyDown={(e) => {
            const step = e.shiftKey ? 30 : 5;
            const delta = (
              {
                ArrowLeft: [-step, 0],
                ArrowRight: [step, 0],
                ArrowUp: [0, step],
                ArrowDown: [0, -step],
              } as Record<string, number[]>
            )[e.key];
            if (delta) {
              e.preventDefault();
              rotate(view.yaw + delta[0], view.pitch + delta[1]);
            }
            if (e.key === "Home") set(home);
          }}
        />
        <p>
          Drag or use the arrow keys to rotate. Select a point to inspect its
          redshift.
        </p>
        <div className="volumeTools">
          <button
            onClick={() => {
              set(home);
              pick(undefined);
            }}
          >
            Reset view
          </button>
          <button onClick={() => rotate(view.yaw + 90, view.pitch)}>
            Rotate 90°
          </button>
          <button
            aria-pressed={view.rings}
            onClick={() => update({ rings: !view.rings })}
          >
            Reference grid
          </button>
        </div>
        <p>
          Viewing axis · RA {((view.yaw + 360) % 360).toFixed(1)}° · Dec{" "}
          {view.pitch.toFixed(1)}°
        </p>
      </div>
      <div className="volumeInfo">
        <small>
          {quick ? "DES DRAG PREVIEW · 100,000" : "COMOVING RADIUS"}　 /　{" "}
          {count(counts.reduce((a, b) => a + b, 0))} RECORDS IN VIEW
        </small>
        <h2>{distance(view.radius)} from us</h2>
        <div className="volumeTools">
          {(
            [
              ["Horizon", today.distance],
              ["Quasars", 9000],
              ["Galaxies", 3350],
              ["Nearby", 300],
            ] as const
          ).map(([label, r]) => (
            <button
              key={label}
              aria-pressed={view.radius === r}
              onClick={() => update({ radius: r })}
            >
              {label}
            </button>
          ))}
        </div>
        <label>
          Radius
          <input
            type="range"
            aria-label="Survey radius"
            min={Math.log(100)}
            max={Math.log(today.distance)}
            step="any"
            value={Math.log(view.radius)}
            onChange={(e) =>
              update({
                radius: Math.min(today.distance, Math.exp(+e.target.value)),
              })
            }
          />
        </label>
        <label>
          Redshift limit
          <input
            aria-label="Survey redshift limit"
            type="range"
            min={minRedshift}
            max={Math.log1p(lastScattering)}
            step="any"
            value={Math.log1p(rim?.z ?? lastScattering)}
            onChange={(e) =>
              update({
                radius: epoch(
                  Math.min(lastScattering, Math.expm1(+e.target.value)),
                ).comoving,
              })
            }
          />
          <output>{rim ? "z " + rim.z.toFixed(3) : "Horizon"}</output>
        </label>
        <p>
          {rim
            ? "At this radius, light left when the universe was " +
              (rim.age < 0.01
                ? Math.round(rim.age * 1e6).toLocaleString("en-US") +
                  " thousand"
                : rim.age.toFixed(3) + " billion") +
              " years old."
            : "The outer rim lies beyond the oldest light we can see."}
        </p>
        <label>
          Slice thickness
          <input
            type="range"
            aria-label="Volume thickness"
            value={view.half * 100}
            min="1"
            max="100"
            onChange={(e) =>
              update({
                half: +e.target.value / 100,
                offset:
                  Math.sign(view.offset) *
                  Math.min(Math.abs(view.offset), 1 - +e.target.value / 100),
              })
            }
          />
          <output>{distance(2 * view.half * view.radius)}</output>
        </label>
        <label>
          Slice center
          <input
            type="range"
            aria-label="Volume offset"
            min={-100 + view.half * 100}
            max={100 - view.half * 100}
            value={100 * view.offset}
            disabled={view.half === 1}
            onChange={(e) => update({ offset: +e.target.value / 100 })}
          />
          <output>{distance(view.offset * view.radius)}</output>
        </label>
        <div className="volumeLayers">
          {layers.map((l, i) => {
            const unavailable =
              errors.includes(i) || (i === 3 && missing) || (i === 2 && failed);
            const ready = clouds.some((c) => c.layer === i);
            return (
              <button
                key={l.name}
                aria-pressed={view.show[i]}
                title={l.note}
                onClick={() =>
                  update({ show: view.show.map((v, j) => (i === j ? !v : v)) })
                }
              >
                <i style={{ background: l.color }} />
                {l.name}
                <span>
                  {unavailable
                    ? "Unavailable"
                    : !ready
                      ? "Loading…"
                      : !view.show[i]
                        ? "Hidden"
                        : count(counts[i])}
                </span>
              </button>
            );
          })}
        </div>
        <label>
          DES Y3
          <select
            aria-label="DES volume sample"
            value={shell}
            onChange={(e) => {
              choose(+e.target.value);
              if (picked?.layer === 2) pick(undefined);
              update({ show: view.show.map((x, i) => x || i === 2) });
            }}
          >
            <option value={-1}>100,000 sample</option>
            <option value={-2}>
              All 2,594,036 ·{" "}
              {shell === -2 ? des.length + "/30 slices" : "load on demand"}
            </option>
            {Array.from({ length: 30 }, (_, i) => (
              <option key={i} value={i}>
                {bounds(i)}
              </option>
            ))}
          </select>
        </label>
        {shell === -2 && preview && des.length === 30 && (
          <p>
            While dragging, DES uses its fixed random sample of 100,000. Release
            to draw all 30 slices and restore full counts.
          </p>
        )}
        {shell === -2 && des.length < 30 && !failed && (
          <p role="status">
            Partial sky · loading complete DES catalog ({des.length} / 30).
          </p>
        )}
        <label>
          Far hemisphere
          <select
            aria-label="Last scattering surface"
            value={mission}
            onChange={(e) => select(e.target.value as typeof mission)}
          >
            <option value="planck">Planck · SMICA</option>
            <option value="wmap">WMAP · ILC</option>
            <option value="off">Hide microwave sky</option>
          </select>
        </label>
        {bad ? (
          <p role="alert">
            Microwave layer unavailable. Run npm run data:matched.
          </p>
        ) : !full ? (
          <p>Last scattering lies outside this radial cut.</p>
        ) : (
          mission !== "off" && (
            <p>
              At {distance(cmb.comoving)} · blue is cooler, amber warmer. Dark
              gaps are masked. The near half is open to show the interior.
            </p>
          )
        )}
        <div className="volumeTools">
          <button
            disabled={!early}
            onClick={() => {
              if (!early) return;
              let row = early.record(0);
              for (let i = 1; i < early.count; i++) {
                const t = early.record(i);
                if (t.z > row.z) row = t;
              }
              highlight({ ...row, layer: 5 });
            }}
          >
            Farthest JADES observation
          </button>
          <button onClick={() => sky()}>Microwave sky ↗</button>
        </div>
        {picked && epochData && lookup && (
          <div className="volumeRead" aria-live="polite">
            <strong>{marked(picked)}</strong>
            <p>
              RA {picked.ra.toFixed(5)}° · Dec {picked.dec.toFixed(5)}° · z{" "}
              {picked.z.toFixed(5)} {picked.quality && " · " + picked.quality}
            </p>
            <p>
              {distance(epochData.comoving)} comoving ·{" "}
              {epochData.lookback.toFixed(3)} billion years ago · universe age{" "}
              {epochData.age.toFixed(3)} Gyr
            </p>
            {map && (
              <p>
                Same sky direction · {mission === "planck" ? "Planck" : "WMAP"}{" "}
                {Number.isFinite(map[lookup.index])
                  ? map[lookup.index].toFixed(1) + " µK"
                  : "masked"}{" "}
                · 5° beam
              </p>
            )}
            {!visible && <p>Outside the current slice or hidden layer.</p>}
            <p>
              {layers[picked.layer].note}{" "}
              <a
                href={layers[picked.layer].url}
                target="_blank"
                rel="noreferrer"
              >
                Source ↗
              </a>
            </p>
            <button onClick={() => highlight(picked)}>Locate</button>{" "}
            <button
              onClick={() => trace({ name: marked(picked), z: picked.z })}
            >
              Follow this light ↗
            </button>{" "}
            <button
              onClick={() =>
                sky({ name: marked(picked), lon: lookup.l, lat: lookup.b })
              }
            >
              Compare this direction ↗
            </button>
          </div>
        )}
        <details>
          <summary>Scale and survey limits</summary>
          <p>
            The white rim marks the particle horizon at{" "}
            {distance(today.distance)}. The amber surface shows photon last
            scattering. The dashed circle marks the Hubble radius at{" "}
            {distance(hubbleMpc)}. These are observer-centered distances in a
            flat universe. They do not establish an edge to space.
          </p>
          <p>
            Positions retain both sky coordinates. Orthographic projection
            compresses depth. Positive slice offsets point toward you. The
            reference sky stays behind the slice. Points show observations at
            different epochs along our past light cone.
          </p>
          <p>
            Blank directions and redshift gaps may be unobserved. Counts include
            repeat targets and overlap between surveys. Dot brightness depends
            on projection and sampling. This is unsuitable for measuring
            density.
          </p>
          {layers.map((l) => (
            <p key={l.name}>
              <a href={l.url} target="_blank" rel="noreferrer">
                {l.name}
              </a>{" "}
              · {l.note}
            </p>
          ))}
        </details>
      </div>
    </div>
  );
}
