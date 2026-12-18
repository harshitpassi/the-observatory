import { Atlas } from "../atlas/Atlas";
import {
  bookmark,
  bookmarkSchema,
  capture,
  download,
  jsonDownload,
  readCamera,
} from "../tours/bookmarks";
import { Collection } from "./Collection";
import maps from "../../data/curated/maps.json";
import React, { useState, useEffect, useLayoutEffect, useRef } from "react";
import { createRoot } from "react-dom/client";
import { create, europaLabel } from "../render/sky";
import { observer, moon, rad } from "../astro";
import c from "../../data/curated/chapter.json";
import pin from "../../data/curated/frame.json";
import { initial, clamp, distance, stages } from "../tours/chapter";
import "./style.css";
const gl = !!document.createElement("canvas").getContext("webgl2");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
export function App() {
  const [atlas, wide] = useState(false);
  const [offline, restrict] = useState(
      localStorage.getItem("offline") === "yes",
    ),
    [checking, check] = useState(false),
    [message, notify] = useState("");
  async function refresh() {
    if (offline || checking) return;
    check(true);
    try {
      const r = await fetch("/refresh", {
        method: "POST",
        headers: { "X-Observatory": "refresh" },
      });
      notify(
        r.ok
          ? "Checked both collections"
          : "Check failed. Retry with npm run data:sync.",
      );
      report(await (await fetch("/cache/health.json")).json());
    } catch {
      notify("Offline · cached catalog retained");
    } finally {
      check(false);
    }
  }
  useEffect(() => {
    if (offline || location.port !== "4173") return;
    const poll = async () => {
      if (document.hidden || !navigator.onLine) return;
      try {
        const h = await (await fetch("/cache/health.json")).json();
        if (
          ["Jupiter", "Europa"].some(
            (k) =>
              !h[k]?.attempt ||
              Date.now() - Date.parse(h[k].attempt) > 86400000,
          )
        )
          await refresh();
      } catch {
        notify("No local health report");
      }
    };
    const id = setInterval(poll, 3600000);
    void poll();
    return () => clearInterval(id);
  }, [offline]);
  const [v, set] = useState<typeof initial>(readCamera),
    [speed, run] = useState(0),
    [drawer, inspect] = useState(false),
    [hidden, hide] = useState(false),
    [idle, sleep] = useState(false),
    [viewer, view] = useState(!gl),
    [missing, fail] = useState(false),
    [health, report] = useState<any>({}),
    [copied, copy] = useState(false);
  const [available, ready] = useState<string[]>([]);
  const canvas = useRef<HTMLCanvasElement>(null),
    sky = useRef<ReturnType<typeof create> | null>(null),
    drag = useRef<number | null>(null);
  const update = (p: Partial<typeof initial>) => set((a) => ({ ...a, ...p }));
  const t = viewer ? 16 : v.t,
    photo = t < 26,
    land = t >= 42,
    compare = t >= 60 && v.compare,
    site = observer(v.lon);
  const dist =
    v.orbit ||
    distance(reduced ? Math.min(41, 26 + Math.floor((t - 26) / 5) * 5) : t);
  const label =
    !photo && !land
      ? europaLabel(v.yaw, v.pitch, dist, v.fov, innerWidth, innerHeight)
      : null;
  const stage = stages.filter((s) => s[1] <= t).at(-1)!;
  const jump = (n: number) => {
    view(false);
    run(0);
    set({ ...initial, t: gl ? n : 0 });
    hide(false);
  };
  const play = (s = 1) => {
    if (!gl) {
      view(true);
      return;
    }
    view(false);
    if (v.t >= 75 && s > 0) jump(0);
    set((a) => ({ ...a, zoom: 1, x: 0, y: 0, yaw: 0, pitch: 0, orbit: 0 }));
    run(s);
    hide(false);
  };
  const toggle = () => (viewer ? hide(!hidden) : speed ? run(0) : play());
  useEffect(() => {
    fetch("/cache/health.json")
      .then((r) => r.json())
      .then(report)
      .catch(() => {});
    if (gl)
      sky.current = create(canvas.current!, (name) =>
        ready((a) => [...a, name]),
      );
    const resize = () => set((a) => ({ ...a }));
    const surface = canvas.current!;
    const lost = (e: Event) => {
      e.preventDefault();
      run(0);
      notify("WebGL context lost. Waiting for restoration.");
    };
    const restored = () => {
      resize();
      notify("WebGL restored.");
    };
    surface.addEventListener("webglcontextlost", lost);
    surface.addEventListener("webglcontextrestored", restored);
    document.addEventListener("visibilitychange", resize);
    let timer = 0;
    const awake = () => {
      sleep(false);
      clearTimeout(timer);
      timer = window.setTimeout(() => sleep(true), 4000);
    };
    awake();
    window.addEventListener("pointermove", awake);
    window.addEventListener("keydown", awake);
    window.addEventListener("resize", resize);
    return () => {
      surface.removeEventListener("webglcontextlost", lost);
      surface.removeEventListener("webglcontextrestored", restored);
      document.removeEventListener("visibilitychange", resize);
      sky.current?.dispose();
      clearTimeout(timer);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", awake);
      window.removeEventListener("keydown", awake);
    };
  }, []);
  useEffect(() => {
    if (!photo && !document.hidden)
      sky.current?.draw(t, v.lon, v.fov, v.yaw, v.pitch, dist, compare);
  }, [v, viewer, available]);
  useEffect(() => {
    const save = () => localStorage.setItem("chapter1", JSON.stringify(v));
    window.addEventListener("pagehide", save);
    if (!speed) save();
    return () => window.removeEventListener("pagehide", save);
  }, [v, speed]);
  useEffect(() => {
    if (!speed) return;
    let id = 0,
      last = performance.now();
    function tick(now: number) {
      const dt = Math.min(0.15, (now - last) / 1000);
      last = now;
      if (!document.hidden)
        set((a) => ({ ...a, t: clamp(a.t + dt * speed, 0, 75) }));
      id = requestAnimationFrame(tick);
    }
    id = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(id);
  }, [speed]);
  useEffect(() => {
    if ((speed > 0 && t === 75) || (speed < 0 && t === 0)) run(0);
  }, [t, speed]);
  // Install shortcuts before paint, including when restoring a WebGL shot.
  useLayoutEffect(() => {
    function key(e: KeyboardEvent) {
      if (atlas) return;
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (e.key === "Escape") {
        inspect(false);
        view(false);
        hide(false);
        run(0);
        return;
      }
      if (
        e.target instanceof HTMLButtonElement &&
        ["Enter", " "].includes(e.key) &&
        e.target.matches(":focus-visible")
      )
        return;
      if (
        viewer ||
        e.target instanceof HTMLSelectElement ||
        (e.target instanceof HTMLInputElement && e.target.type !== "range")
      )
        return;
      if (e.key === " ") {
        e.preventDefault();
        toggle();
      }
      if (e.key === "Enter" && !(e.target instanceof HTMLButtonElement)) play();
      switch (e.key.toLowerCase()) {
        case "b":
          saveView();
          break;
        case "i":
          run(0);
          inspect(!drawer);
          break;
        case "h":
          hide(!hidden);
          break;
        case "j":
          play(-1);
          break;
        case "k":
          run(0);
          break;
        case "l":
          play();
          break;
        case "/":
        case "a":
          e.preventDefault();
          run(0);
          wide(true);
          break;
        case "1":
          jump(35);
          break;
        case "2":
          run(0);
          view(true);

          break;
        case "f":
          update({ yaw: 0, pitch: 0, zoom: 1, x: 0, y: 0, orbit: 0, fov: 60 });
          break;
      }
    }
    window.addEventListener("keydown", key);
    document.documentElement.dataset.shortcuts = "ready";
    return () => {
      window.removeEventListener("keydown", key);
      delete document.documentElement.dataset.shortcuts;
    };
  });
  const scale = viewer
    ? 1
    : reduced
      ? t < 12
        ? 5
        : 1
      : Math.exp(
          Math.log(Math.max(5, (innerWidth / innerHeight) * 3.5)) *
            (1 - clamp(t / 15, 0, 1) ** 2),
        );
  const zoom = scale * v.zoom;
  const mode = photo
    ? "JunoCam · Photograph"
    : land
      ? "Europa · Surface model"
      : "Jupiter · Orbital model";
  const caption = viewer
    ? "Jupiter’s clouds of many colors"
    : t < 12
      ? "What would Jupiter look like from Europa?"
      : photo
        ? "Where on Jupiter are we?"
        : !land
          ? "How far away is Europa?"
          : site.alt < -site.angle / 2
            ? "Jupiter is below the horizon."
            : t < 60
              ? "Jupiter spans " + site.angle.toFixed(2) + "° of sky."
              : "How many Moons fit across Jupiter?";
  const sub = viewer
    ? "Double-click for 1:1   ·   Drag to pan"
    : t < 12
      ? t === 0 && !speed
        ? "Enter to begin the 75-second journey"
        : "Look for the bright ovals at the border between cloud bands."
      : photo
        ? "Above the south polar region. Precise footprint unavailable."
        : !land
          ? "The centers are " +
            Math.round(Math.hypot(...c.j)).toLocaleString() +
            " km apart."
          : t < 60
            ? "Equatorial diameter · simultaneous geometric positions"
            : (site.angle / moon).toFixed(1) +
              " lunar diameters   ·   Earth-center view " +
              moon.toFixed(3) +
              "°";
  const saveView = () => {
    run(0);
    const entry = bookmark(v, available);
    localStorage.setItem("bookmark", JSON.stringify(entry));
    jsonDownload(entry, "observatory-view.json");
    notify("View saved locally and exported.");
  };
  function restoreView(text: string) {
    try {
      const b = bookmarkSchema.parse(JSON.parse(text));
      if (!gl && b.view.t >= 26) throw Error("WebGL2 required");
      const current = bookmark(b.view, available);
      const absent = b.assetIds.filter(
        (x) => !current.assetIds.includes(x) || (x === pin.id && missing),
      );
      run(0);
      view(false);
      set(b.view);
      notify(
        absent.length
          ? "Missing assets: " + absent.join(", ")
          : b.catalogRevision !== current.catalogRevision
            ? "Catalog has changed."
            : "View restored.",
      );
    } catch {
      notify(
        "Unable to restore this view. Check the file version, epoch and WebGL2 availability.",
      );
    }
  }
  const chrome = !hidden && !(speed && idle && !drawer);
  return (
    <>
    <main inert={atlas}>
      <section
        aria-label={mode + " — " + caption}
        onPointerDown={(e) => {
          run(0);
          drag.current = e.pointerId;
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerUp={() => (drag.current = null)}
        onPointerCancel={() => (drag.current = null)}
        onPointerMove={(e) => {
          if (drag.current !== e.pointerId) return;
          if (photo) update({ x: v.x + e.movementX, y: v.y + e.movementY });
          else
            update({
              yaw: v.yaw - e.movementX * 0.14,
              pitch: clamp(v.pitch + e.movementY * 0.14, -80, 80),
            });
        }}
        onWheel={(e) => {
          if (e.metaKey || e.ctrlKey) return;
          run(0);
          const k = Math.exp(clamp(e.deltaY * 0.001, -0.3, 0.3));
          if (photo) update({ zoom: clamp(v.zoom / k, 1 / scale, 30) });
          else if (land) update({ fov: clamp(v.fov * k, 20, 100) });
          else update({ orbit: clamp(dist * k, 82000, 5000000) });
        }}
        onDoubleClick={() => {
          if (photo)
            update({
              zoom: Math.min(
                30,
                4000 / (innerHeight * devicePixelRatio * scale),
              ),
              x: 0,
              y: 0,
            });
        }}
      >
        <canvas ref={canvas} hidden={photo} />
        {photo && !missing && (
          <img
            draggable={false}
            alt="Enhanced JunoCam view of Jupiter’s south polar clouds"
            onError={() => fail(true)}
            src={"/cache/" + pin.sha256 + ".jpg"}
            style={{
              transform:
                "translate(" +
                (v.x + (scale - 1) * innerHeight * 0.039) +
                "px," +
                (v.y + (scale - 1) * innerHeight * 0.045) +
                "px) scale(" +
                zoom +
                ")",
            }}
          />
        )}
        {photo && missing && (
          <article>
            JunoCam frame missing
            <br />
            npm run data:sync -- --target Jupiter
          </article>
        )}
      </section>
      <div className="shade" />
      {label && (
        <div className="moonLabel" style={label}>
          Europa
        </div>
      )}
      <header>
        <div>
          <small>THE OBSERVATORY &nbsp; / &nbsp; 01</small>
          <div>{mode}</div>
        </div>
        <div className="date">
          Scene &nbsp; {c.utc.slice(0, 19).replace("T", " ")} UTC
          <br />
          JunoCam capture &nbsp; 19 May 2017 · Enhanced color
        </div>
      </header>
      {!gl && <article>WebGL2 unavailable · Observations only</article>}
      {!photo && (
        <div className="status">
          {available.includes("Jupiter")
            ? "Hubble OPAL · 5–6 Jan 2024 · Clouds evolve"
            : "Jupiter map missing · Illustrative bands"}
          <div>
            {land
              ? "Illustrative ice · No surface photograph"
              : available.includes("Europa")
                ? "Europa · USGS mosaic · Hatched areas lack coverage"
                : "Europa map missing · Illustrative globe"}
          </div>
          {!land && (
            <div>Jupiter center · {Math.round(dist).toLocaleString()} km</div>
          )}
        </div>
      )}
      {land && (
        <div className="ruler">
          {Array.from({ length: 21 }, (_, i) => (i - 10) * 5)
            .filter((x) => Math.abs(x) < v.fov * 0.25)
            .map((x) => (
              <span
                key={x}
                style={{
                  left:
                    50 +
                    (50 * Math.tan(x * rad)) / Math.tan((v.fov * rad) / 2) +
                    "%",
                }}
              >
                {x}°
              </span>
            ))}
        </div>
      )}
      <div className="caption" hidden={hidden}>
        <small>
          {viewer
            ? "OBSERVATIONS"
            : stage[0].toUpperCase() +
              "   /   " +
              String(Math.floor(t)).padStart(2, "0") +
              " S"}
        </small>
        <h1>{caption}</h1>
        <div>{sub}</div>
      </div>
      {chrome && (
        <footer>
          {land && (
            <div className="site">
              <label>
                Longitude {Math.abs(v.lon).toFixed(0)}° W{" "}
                <input
                  aria-label="Longitude"
                  type="range"
                  min="-180"
                  max="0"
                  value={v.lon}
                  onChange={(e) => {
                    run(0);
                    update({ lon: +e.target.value });
                  }}
                />
              </label>
              <label>
                HFOV {Math.round(v.fov)}°{" "}
                <input
                  aria-label="Field of view"
                  type="range"
                  min="20"
                  max="100"
                  value={v.fov}
                  onChange={(e) => update({ fov: +e.target.value })}
                />
              </label>
              <span>
                0° lat · 1.7 m eye · Sun {site.solar.toFixed(1)}° · Jupiter{" "}
                {site.alt.toFixed(1)}°
              </span>
              <button
                onClick={() => {
                  update({ t: Math.max(60, t), compare: !compare });
                }}
              >
                {compare ? "Hide" : "Show"} Moon
              </button>
            </div>
          )}
          {!viewer && (
            <input
              className="timeline"
              type="range"
              aria-label="Journey time"
              min="0"
              max="75"
              step=".1"
              value={v.t}
              onChange={(e) => jump(+e.target.value)}
            />
          )}
          <nav>
            {!viewer && (
              <>
                <button className="primary" onClick={toggle}>
                  {speed ? "Ⅱ  Pause" : t === 75 ? "↻  Replay" : "▶  Play"}
                </button>
                <button onClick={() => play(-1)} aria-label="Reverse">
                  ◀
                </button>
                {stages.map(([name, n]) => (
                  <button
                    className={name === stage[0] ? "active" : ""}
                    key={n}
                    onClick={() => jump(n)}
                  >
                    {name}
                  </button>
                ))}
              </>
            )}
            <button
              onClick={() =>
                update({
                  yaw: 0,
                  pitch: 0,
                  zoom: 1,
                  x: 0,
                  y: 0,
                  orbit: 0,
                  fov: 60,
                })
              }
            >
              Recenter
            </button>
            <button
              className="atlasLaunch"
              style={{ marginLeft: "auto" }}
              onClick={() => {
                run(0);
                wide(true);
              }}
            >
              Cosmic atlas ↗
            </button>
            <button
              onClick={() => {
                run(0);
                view(!viewer);
              }}
            >
              {viewer ? "Return" : "Observation"}
            </button>
            <button
              onClick={() => {
                run(0);
                inspect(true);
              }}
            >
              Sources ↗
            </button>
            <button onClick={() => hide(true)}>Hide</button>
          </nav>
        </footer>
      )}
      {!chrome && (
        <button
          className="restore"
          onClick={() => {
            hide(false);
            sleep(false);
          }}
        >
          Controls · H
        </button>
      )}
      <div className="credit">
        {photo
          ? "JunoCam · NASA/JPL-Caltech/SwRI/MSSS · G. Eichstädt & S. Doran · CC BY-NC-SA"
          : "JPL Horizons · NAIF · " +
            (available.includes("Jupiter") ? "NASA/ESA Hubble OPAL · " : "") +
            (!land && available.includes("Europa")
              ? "USGS Galileo/Voyager · "
              : "") +
            "Geometric model"}
      </div>
      {drawer && (
        <aside>
          <button autoFocus onClick={() => inspect(false)}>
            Close ×
          </button>
          <h2>Save this view</h2>
          <button onClick={saveView}>Bookmark · B</button>
          <button
            onClick={() =>
              restoreView(localStorage.getItem("bookmark") || "null")
            }
          >
            Restore last
          </button>
          <label className="load">
            Open JSON
            <input
              aria-label="Open bookmark"
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (file && file.size < 100000) restoreView(await file.text());
              }}
            />
          </label>
          <button
            onClick={async () => {
              try {
                download(
                  await capture(canvas.current!, photo),
                  "observatory.png",
                );
              } catch {
                notify("Image unavailable");
              }
            }}
          >
            Clean PNG
          </button>
          <button
            onClick={() =>
              jsonDownload(bookmark(v, available), "observatory.credits.json")
            }
          >
            Credits JSON
          </button>
          <p role="status">{message}</p>
          <h2>What was photographed?</h2>
          <p>
            JunoCam looked back at Jupiter on 19 May 2017. The white ovals are
            storms. Color differences were amplified during processing.
          </p>
          <a href={pin.publisherPage} target="_blank" rel="noreferrer">
            NASA Photojournal · PIA21392 ↗
          </a>
          <p>{pin.credit}</p>
          <button
            onClick={async () => {
              await navigator.clipboard.writeText(pin.credit);
              copy(true);
            }}
          >
            {copied ? "Copied" : "Copy credit"}
          </button>
          <h2>What was calculated?</h2>
          <p>
            JPL Horizons positions and the NAIF IAU_EUROPA frame fix the view at{" "}
            {c.utc}. Jupiter is a sphere with its equatorial radius. The ice
            horizon is illustrative. The historical cloud map is a three-filter
            color composite, not a reconstruction of the exact scene time.
            Hatching marks missing coverage. Europa has no observed terrain
            south of 83° S in this product.
          </p>
          {maps.map((m) => (
            <p key={m.target}>
              <a href={m.publisherPage} target="_blank" rel="noreferrer">
                {m.target} ·{" "}
                {available.includes(m.target)
                  ? "Map loaded"
                  : "Map unavailable"}{" "}
                ↗
              </a>
              <br />
              {m.credit}
              <br />
              {m.projection.resolution} ·{" "}
              <a href={m.label} target="_blank" rel="noreferrer">
                Projection notes
              </a>
            </p>
          ))}
          <p>
            Diameter = 2 asin(radius / distance). At this site Jupiter is{" "}
            {Math.round(site.j.length()).toLocaleString()} km away. The Moon
            comparison uses {Math.round(c.moonDistance).toLocaleString()} km.
          </p>
          <a
            href="https://ssd.jpl.nasa.gov/horizons/"
            target="_blank"
            rel="noreferrer"
          >
            JPL Horizons ↗
          </a>
          <h2>NASA collection</h2>
          <label>
            <input
              type="checkbox"
              checked={offline}
              onChange={(e) => {
                restrict(e.target.checked);
                localStorage.setItem(
                  "offline",
                  e.target.checked ? "yes" : "no",
                );
              }}
            />{" "}
            Offline only
          </label>
          <button disabled={offline || checking} onClick={refresh}>
            {checking ? "Checking…" : "Refresh now"}
          </button>

          {["Jupiter", "Europa"].map((k) => (
            <p key={k}>
              {k} · {health[k]?.errors?.length ? "Refresh failed · " : ""}
              {health[k]?.lastSuccess || "No cached check"}
              <br />
              Newest verified in this collection ·{" "}
              {health[k]?.newestVerifiedCapture || "None"}
            </p>
          ))}
          <p>
            Space pause · J/K/L reverse, stop, play · F recenter · H controls ·
            I sources · Esc exit
          </p>
        </aside>
      )}
      {viewer && (
        <Collection
          onClose={() => {
            view(false);
            hide(false);
          }}
        />
      )}
    </main>
    {atlas && <Atlas exit={() => wide(false)} />}
    </>
  );
}
if (document.getElementById("root"))
  createRoot(document.getElementById("root")!).render(<App />);
