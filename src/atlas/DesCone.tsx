import { useEffect, useRef, useState } from "react";
import meta from "../../reports/des-cone.json";
import {
  loadCone,
  measure,
  gridAt,
  skyAt,
  w,
  h,
  type Grid,
  type Mode,
} from "./coneGrid";
import { bounds, edge, desOrigin } from "./desProfile";
import { desDistance, findDes } from "./desSpace";
import "./cone.css";
const rad = Math.PI / 180,
  start = gridAt(desOrigin.ra, desOrigin.dec);
const radii = Array.from({ length: meta.bands + 1 }, (_, i) =>
  desDistance(edge(i)),
);
const scale = 448 / radii[meta.bands];
const clamp = (n: number, max: number) => Math.min(max - 1, Math.max(0, n));
const fmt = (n: number) =>
  n.toLocaleString("en-US", { maximumFractionDigits: 2 });
function color(v: number | null, mode: Mode) {
  if (v === null || (mode === "coverage" && !v)) return "#070e18";
  const delta =
    mode === "coverage" ? v : Math.max(-1, Math.min(1, (v - 1) * 1.7));
  const endpoint =
    delta < 0
      ? [74, 172, 251]
      : mode === "coverage"
        ? [99, 234, 193]
        : [255, 168, 69];
  return (
    "rgb(" +
    endpoint
      .map((a, i) =>
        Math.round(
          [32, 42, 57][i] * (1 - Math.abs(delta)) + a * Math.abs(delta),
        ),
      )
      .join(",") +
    ")"
  );
}
type Hit = NonNullable<Awaited<ReturnType<typeof findDes>>>;
export function DesCone({
  close,
  visit,
}: {
  close: () => void;
  visit: (hit: Hit) => void;
}) {
  const [grids, set] = useState<Grid[]>(),
    [bad, fail] = useState(false);
  const [[x, y, b], move] = useState([...start, 2]),
    [mode, choose] = useState<Mode>("weighted");
  const [span, smooth] = useState(1),
    [band, width] = useState(3),
    [message, say] = useState("");
  const map = useRef<HTMLCanvasElement>(null),
    cone = useRef<HTMLCanvasElement>(null);
  const lookup = useRef<AbortController | null>(null);
  useEffect(() => {
    const ctrl = new AbortController();
    loadCone(ctrl.signal)
      .then((v) => {
        if (!ctrl.signal.aborted) set(v);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) fail(true);
      });
    return () => ctrl.abort();
  }, []);
  useEffect(() => {
    say("");
    return () => lookup.current?.abort();
  }, [x, y, b]);
  const lo = clamp(y - band, h),
    hi = clamp(y + band, h);
  useEffect(() => {
    if (!grids) return;
    const c = map.current!.getContext("2d")!,
      p = cone.current!.getContext("2d")!;
    for (let j = 0; j < h; j++)
      for (let i = 0; i < w; i++) {
        c.fillStyle = color(measure(grids[b], i, j, j, span, mode).value, mode);
        c.fillRect(i * 7, j * 7, 7, 7);
      }
    c.fillStyle = "#98e5ce15";
    c.fillRect(0, lo * 7, w * 7, 7 * (hi - lo + 1));
    c.strokeStyle = "#afffea90";
    c.lineWidth = 2;
    c.strokeRect(0, lo * 7, w * 7, 7 * (hi - lo + 1));
    c.strokeStyle = "white";
    c.strokeRect(x * 7 - 2, y * 7 - 2, 11, 11);
    p.fillStyle = "#070e18";
    p.fillRect(0, 0, 980, 510);
    function tile(i: number, k: number) {
      const angle = (i - w / 2 - 90) * rad;
      p.beginPath();
      p.arc(490, 474, radii[k + 1] * scale, angle, angle + rad);
      p.arc(490, 474, radii[k] * scale, angle + rad, angle, true);
      p.closePath();
    }
    grids.forEach((g, k) => {
      for (let i = 0; i < w; i++) {
        tile(i, k);
        p.fillStyle = color(measure(g, i, lo, hi, span, mode).value, mode);
        p.fill();
        p.strokeStyle = p.fillStyle;
        p.lineWidth = 0.65;
        p.stroke();
      }
    });
    p.font = "17px system-ui";
    p.textAlign = "center";
    for (const k of [0, 10, 20, meta.bands].filter(
      (v, i, a) => v < radii.length && a.indexOf(v) === i,
    )) {
      const r = radii[k] * scale;
      p.strokeStyle = k === 20 ? "#e4ba8b" : "#c1d5ef66";
      p.lineWidth = 1.3;
      p.beginPath();
      p.arc(490, 474, r, -160 * rad, -20 * rad);
      p.stroke();
      p.fillStyle = "#c4d6ec";
      p.fillText(
        "z " + edge(k).toFixed(2),
        490 + r * Math.sin(70 * rad),
        496 - r * Math.cos(70 * rad),
      );
    }
    p.strokeStyle = "#b1ffed80";
    p.beginPath();
    p.moveTo(490, 474);
    p.lineTo(
      490 + 448 * Math.sin((x + 0.5 - w / 2) * rad),
      474 - 448 * Math.cos((x + 0.5 - w / 2) * rad),
    );
    p.stroke();
    tile(x, b);
    p.strokeStyle = "white";
    p.lineWidth = 2;
    p.stroke();
    p.fillStyle = "white";
    p.fillText("Observer", 490, 498);
  }, [grids, x, y, b, lo, hi, mode, span]);
  function chart(wedge: boolean) {
    return (
      <canvas
        width={980}
        height={wedge ? 510 : 588}
        ref={wedge ? cone : map}
        tabIndex={0}
        aria-label={wedge ? "DES distance wedge" : "DES equal area sky"}
        onKeyDown={(e) => {
          const dx =
              Number(e.key === "ArrowRight") - Number(e.key === "ArrowLeft"),
            dy = Number(e.key === "ArrowDown") - Number(e.key === "ArrowUp");
          if (!dx && !dy) return;
          e.preventDefault();
          move([
            clamp(x + dx, w),
            wedge ? y : clamp(y + dy, h),
            wedge ? clamp(b - dy, meta.bands) : b,
          ]);
        }}
        onClick={(e) => {
          const box = e.currentTarget.getBoundingClientRect(),
            u = ((e.clientX - box.left) * 980) / box.width,
            v = ((e.clientY - box.top) * e.currentTarget.height) / box.height;
          if (!wedge) {
            move([clamp(Math.floor(u / 7), w), clamp(Math.floor(v / 7), h), b]);
            return;
          }
          const r = Math.hypot(u - 490, 474 - v) / scale,
            i = Math.floor(Math.atan2(u - 490, 474 - v) / rad + w / 2),
            k = radii.findIndex((a) => a >= r) - 1;
          if (i >= 0 && i < w && k >= 0) move([i, y, k]);
        }}
      />
    );
  }
  const [ra, dec] = skyAt(x, y),
    sample = grids && measure(grids[b], x, y, y, span, mode),
    strip = grids && measure(grids[b], x, lo, hi, span, mode);
  const label = (v: number | null) =>
    v === null
      ? "Withheld"
      : mode === "coverage"
        ? (100 * v).toFixed(1) + "%"
        : v.toFixed(3) + " ×";
  return (
    <div className="horizon conePanel">
      <header>
        <div>
          <small>DARK ENERGY SURVEY　 /　 YEAR 3</small>
          <h1>Galaxy light cone</h1>
        </div>
        <button onClick={close}>← Cosmic atlas</button>
      </header>
      {bad ? (
        <p role="alert">
          Survey grid unavailable. Run npm run data:des-cone to restore it.
        </p>
      ) : !sample || !strip ? (
        <p>Checking the survey grid…</p>
      ) : (
        <>
          <div className="coneControls">
            <label>
              Display{" "}
              <select
                aria-label="Density statistic"
                value={mode}
                onChange={(e) => choose(e.target.value as Mode)}
              >
                <option value="weighted">Weighted / expected</option>
                <option value="raw">Count / expected</option>
                <option value="control">Random split A / B</option>
                <option value="coverage">Survey coverage</option>
              </select>
            </label>
            <label>
              Pooling{" "}
              <select
                aria-label="Pooling radius"
                value={span}
                onChange={(e) => smooth(+e.target.value)}
              >
                {[0, 1, 2, 4].map((i) => (
                  <option key={i} value={i}>
                    {i ? "±" + i + " cells" : "Single cell"}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Sky strip{" "}
              <select
                aria-label="Sky strip width"
                value={band}
                onChange={(e) => width(+e.target.value)}
              >
                {[0, 3, 7, 15, h].map((i) => (
                  <option key={i} value={i}>
                    {i === h ? "All rows" : 2 * i + 1 + " rows"}
                  </option>
                ))}
              </select>
            </label>
            <button onClick={() => move([...start, 2])}>
              Cold Spot direction
            </button>
          </div>
          <div className="coneCharts">
            <div>
              <h2>Sky at one redshift</h2>
              <p>
                {bounds(b)} · {fmt(radii[b])}–{fmt(radii[b + 1])} Mpc
              </p>
              {chart(false)}
              <label>
                Redshift slice{" "}
                <input
                  aria-label="DES cone slice"
                  type="range"
                  min={0}
                  max={meta.bands - 1}
                  value={b}
                  onChange={(e) => move([x, y, +e.target.value])}
                />
              </label>
            </div>
            <div>
              <h2>Distance through the strip</h2>
              <p>
                Rows {lo + 1}–{hi + 1} · comoving distance increases outward
              </p>
              {chart(true)}
              <p>
                Click either map or focus it and use the arrow keys. The wedge
                combines the highlighted sky rows at each longitude.
              </p>
            </div>
          </div>
          <div className="coneKey">
            {mode === "coverage" ? (
              "0%　 ░▒▓　100%"
            ) : (
              <>
                <span>Blue ≤ 0.41 ×</span>　 1 × reference　{" "}
                <b>Amber ≥ 1.59 ×</b>　 Black · insufficient coverage or
                controls
              </>
            )}
          </div>
          <div className="coneCharts">
            <div aria-live="polite">
              <h2>Sky cell　{label(sample.value)}</h2>
              <p>
                Center RA {ra.toFixed(3)}° · Dec {dec.toFixed(3)}°　 /　{" "}
                {fmt(sample.raw)} galaxies · {fmt(sample.support)} randoms ·{" "}
                {fmt(sample.area)} deg² before pooling
              </p>
              {sample.example > 0 && (
                <button
                  onClick={async () => {
                    lookup.current?.abort();
                    const ctrl = (lookup.current = new AbortController());
                    say("Locating galaxy…");
                    try {
                      const hit = await findDes(sample.example, ctrl.signal);
                      if (ctrl.signal.aborted) return;
                      if (!hit) throw Error();
                      visit(hit);
                    } catch {
                      if (!ctrl.signal.aborted)
                        say("Galaxy lookup unavailable.");
                    }
                  }}
                >
                  Locate DES {sample.example} ↗
                </button>
              )}{" "}
              {message}
            </div>
            <div>
              <h2>Wedge cell　{label(strip.value)}</h2>
              <p>
                {fmt(strip.raw)} galaxies · {fmt(strip.support)} randoms ·{" "}
                {fmt(strip.area)} deg² before pooling
              </p>
              {mode !== "coverage" && (
                <p>
                  After pooling, the sky cell compares {fmt(sample.observed)}{" "}
                  with {fmt(sample.expected)} expected. The wedge compares{" "}
                  {fmt(strip.observed)} with {fmt(strip.expected)}.
                </p>
              )}
            </div>
          </div>
          <details>
            <summary>Selection, controls and limits</summary>
            <p>
              {fmt(meta.galaxies)} positive-weight galaxies and{" "}
              {fmt(meta.randoms)} random positions over {fmt(meta.area)} deg².
              Photometric redshifts span 0.15 &lt; z ≤{" "}
              {edge(meta.bands).toFixed(2)}.{" "}
              {meta.bands > 20 &&
                "The sample changes luminosity selection at z = 0.65."}{" "}
              Distance assumes H₀ = 70 km/s/Mpc and Ωₘ = 0.3.
            </p>
            <p>
              Each sky cell covers one square degree on a rotated equal-area
              grid. East is left at the center. Pooling expands each region
              horizontally and vertically before division. Coverage always shows
              the original footprint. Ratios require at least 30% native
              coverage and 20 original randoms. The split test also requires ten
              in group B.
            </p>
            <p>
              Each slice uses its own ratio of galaxy weight or count to survey
              randoms. The split test compares two randomly assigned groups of
              simulated positions, scaled to their totals. Photo-z errors,
              sparse counts and selection affect apparent structure. A low ratio
              alone cannot establish a matter void.
            </p>
            <a
              href="https://des.ncsa.illinois.edu/releases/y3a2/Y3redmagic"
              target="_blank"
              rel="noreferrer"
            >
              DES Y3 redMaGiC release ↗
            </a>
          </details>
        </>
      )}
    </div>
  );
}
