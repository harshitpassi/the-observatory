import { useState, useMemo, useEffect } from "react";
import { Vector3 } from "three";
import { interpolate } from "../astro";
import { solarMarks, LY, AU } from "./space";
import bodies from "../../data/curated/solar.json";
import anchors from "../../data/curated/month-utc.json";
export const epochSeconds = 14 * 86400 + 84000,
  limit = 30 * 86400;
export type Month = {
  startJD: number;
  seconds: number;
  records: Record<string, { rows: number[][]; step: number }>;
};
export function utc(t: number) {
  if (t < 0 || t > limit) throw RangeError("Outside UTC anchors");
  const day = Math.min(29, Math.floor(t / 86400)),
    f = t / 86400 - day;
  return new Date(
    Date.parse(anchors[day]) * (1 - f) + Date.parse(anchors[day + 1]) * f,
  ).toISOString();
}
export function sample(data: Month, t: number) {
  const pos = (id: number) => {
    const { rows, step } = data.records[id];
    return new Vector3(...interpolate(rows, t, step));
  };
  const origin = pos(10);
  return solarMarks.map((m, i) => {
    const posLY = pos(bodies[i].id).sub(origin).divideScalar(LY);
    return {
      ...m,
      pos: posLY,
      url: "https://ssd.jpl.nasa.gov/horizons/",
      note:
        (posLY.length() / AU).toFixed(5) +
        " AU from the Sun. Geometric centers, enlarged symbols.",
    };
  });
}
export function useMotion(active: boolean) {
  const [data, load] = useState<Month | null>(null),
    [t, time] = useState(epochSeconds),
    [rate, speed] = useState(0),
    [error, fail] = useState(false);
  useEffect(() => {
    const abort = new AbortController();
    fetch("/cache/month.json", { signal: abort.signal })
      .then((r) => r.json())
      .then((m: Month) => {
        if (
          m.startJD !== 2460297.5 ||
          m.seconds !== limit ||
          !bodies.every((b) => {
            const r = m.records[b.id];
            return r && r.rows.length === limit / r.step + 1;
          })
        )
          throw Error("Invalid interval");
        if (!abort.signal.aborted) load(m);
      })
      .catch(() => {
        if (!abort.signal.aborted) fail(true);
      });
    return () => abort.abort();
  }, []);
  useEffect(() => {
    if (!active || (t === 0 && rate < 0) || (t === limit && rate > 0)) speed(0);
  }, [active, t, rate]);
  useEffect(() => {
    if (!rate || !active) return;
    let last = performance.now(),
      id = 0;
    function tick(now: number) {
      const dt = Math.min(150, now - last);
      last = now;
      if (!document.hidden)
        time((a) => Math.min(limit, Math.max(0, a + (dt * rate) / 1000)));
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [rate, active]);
  const marks = useMemo(() => (data ? sample(data, t) : solarMarks), [data, t]);
  const controls = data ? (
    <div className="timeControls">
      <button
        aria-label="Reverse one hour per second"
        onClick={() => speed(-3600)}
      >
        ◀
      </button>
      <button onClick={() => speed(rate ? 0 : 3600)}>
        {rate ? "Pause" : "Play"}
      </button>
      <button onClick={() => speed(86400)}>Day/s</button>
      <span>{rate ? rate.toLocaleString() + "×" : "Paused"}</span>
      <input
        aria-label="Solar system time"
        type="range"
        min={0}
        max={limit}
        step={60}
        value={t}
        onChange={(e) => {
          speed(0);
          time(+e.target.value);
        }}
      />
      <button
        onClick={() => {
          speed(0);
          time(epochSeconds);
        }}
      >
        Epoch
      </button>
    </div>
  ) : error ? (
    <span>Fixed epoch · run npm run ephemeris:month for motion</span>
  ) : null;
  return {
    marks,
    controls,
    date: utc(t).slice(0, 19).replace("T", " ") + " UTC",
  };
}
