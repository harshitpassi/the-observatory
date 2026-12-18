import { DesCone } from "./DesCone";
import { DesExplorer } from "./DesExplorer";
import { desMark, findDes, loadDes, type DesLayer } from "./desSpace";
import { bounds } from "./desProfile";
import { ClusterBrowser } from "./ClusterBrowser";
import { loadClusters, clusterMark, type Catalogs } from "./clusters";
import { VoidExplorer } from "./VoidExplorer";
import { Lens } from "../field/LensExplorer";
import { Field } from "../field/Field";
import { Horizon } from "../sky/Horizon";
import { loadQuasars, positions, distanceAt } from "./quasars";
import { Microwave, type Sightline } from "../sky/Microwave";
import { useSurvey } from "./useSurvey";
import { Collection, targetNames } from "../ui/Collection";
import planetFrames from "../../data/curated/planets.json";
import React, { useEffect, useRef, useState, useMemo } from "react";

import {
  direction,
  AU,
  MPC,
  centerFor,
  format,
  minLog,
  maxLog,
  stops,
  type Catalog,
  type Mark,
} from "./space";
import { pickSurvey, draw, buildLayers, type Hit, type Camera } from "./draw";
import { clamp } from "../tours/chapter";
import { useMotion } from "./Motion";
import { jupiter } from "./space";
import "./atlas.css";
const start = Math.log10(850 * MPC);
const first: Camera = {
  log: start,
  center: centerFor(start),
  yaw: 0.55,
  tilt: 0.87,
  slab: 1.35,
  selected: "",
};
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
const sources = [
  [
    "SDSS DR16Q · Lyke et al. 2020",
    "https://cdsarc.cds.unistra.fr/viz-bin/cat/VII/289",
  ],
  ["2dFGRS · survey team", "https://cdsarc.cds.unistra.fr/viz-bin/cat/VII/250"],
  ["Hipparcos · ESA 1997", "https://cdsarc.cds.unistra.fr/viz-bin/cat/I/239"],
  [
    "Nearby galaxies · McConnachie 2012",
    "https://cdsarc.cds.unistra.fr/viz-bin/cat/J/AJ/144/4",
  ],
  [
    "2MRS · Huchra et al. 2012",
    "https://cdsarc.cds.unistra.fr/viz-bin/cat/J/ApJS/199/26",
  ],
  [
    "Oort Cloud · NASA",
    "https://science.nasa.gov/solar-system/oort-cloud/facts/",
  ],
  [
    "Eridanus · DES follow-up",
    "https://academic.oup.com/mnras/article/510/1/216/6468992",
  ],
];
export function Atlas({ exit }: { exit: () => void }) {
  const [coneOpen, openCone] = useState(false);
  const [desOpen, openDes] = useState(false);
  const [clusterId, openClusters] = useState(""),
    [clusterData, storeClusters] = useState<Catalogs>(),
    [clusterError, clusterFail] = useState(false),
    [overlay, overlayClusters] = useState(false);
  useEffect(() => {
    if (!clusterId || clusterData) return;
    const c = new AbortController();
    clusterFail(false);
    loadClusters(c.signal)
      .then((d) => {
        if (!c.signal.aborted) storeClusters(d);
      })
      .catch(() => {
        if (!c.signal.aborted) clusterFail(true);
      });
    return () => c.abort();
  }, [!!clusterId, clusterData]);
  const clusterMarks = useMemo(
    () =>
      clusterData
        ? [...clusterData.x, ...clusterData.p]
            .map(clusterMark)
            .filter((r): r is Mark => !!r)
        : [],
    [clusterData],
  );
  const [blend, includeSurveys] = useState(false);
  const [slice, setSlice] = useState<number | null>(null),
    [des, layer] = useState<DesLayer>(),
    [desError, setDesError] = useState(false);
  const pendingDes = useRef<DesLayer | undefined>(undefined);
  useEffect(() => {
    if (slice !== null && pendingDes.current?.bin === slice) {
      layer(pendingDes.current);
      pendingDes.current = undefined;
      setDesError(false);
      return;
    }
    layer(undefined);
    setDesError(false);
    if (slice === null) return;
    const controller = new AbortController();
    loadDes(slice, controller.signal)
      .then((v) => {
        if (!controller.signal.aborted) layer(v);
      })
      .catch(() => {
        if (!controller.signal.aborted) setDesError(true);
      });
    return () => controller.abort();
  }, [slice]);
  const [voidTarget, aimVoid] = useState("");
  const [voids, showVoids] = useState(false);
  const [sky, showSky] = useState<boolean | "cold" | Sightline>(false);
  const [lens, showLens] = useState(false);
  const [field, showField] = useState(false),
    [fieldSource, traceField] = useState<{ name: string; z: number }>();
  const [horizon, changeHorizon] = useState<boolean | "volume">(false);
  const showHorizon = (active: boolean) => changeHorizon(active);
  const [album, showAlbum] = useState("");
  const [point, inspect] = useState<Mark | null>(null);
  const [catalog, load] = useState<Catalog | null>(null),
    [indexed, indexMode] = useState(true),
    [error, fail] = useState(false),
    [cam, set] = useState(first),
    [query, search] = useState(""),
    [open, toggle] = useState(false),
    [notes, explain] = useState(false);
  const local = 10 ** cam.log < 1000 * AU;
  const motion = useMotion(
    local &&
      !coneOpen &&
      !desOpen &&
      !clusterId &&
      !album &&
      !sky &&
      !horizon &&
      !lens &&
      !field &&
      !voids,
  );
  const followed = motion.marks.find((m) => m.name === cam.selected);
  const jp = motion.marks.find((m) => m.name === "Jupiter")!.pos;
  const drawCam = local
    ? {
        ...cam,
        center: followed
          ? followed.pos
          : cam.selected
            ? cam.center
            : jp
                .clone()
                .multiplyScalar(centerFor(cam.log).length() / jupiter.length()),
      }
    : cam;
  const { data, galaxies, status } = useSurvey(catalog, cam);
  const desOnly = slice !== null && !blend && 10 ** cam.log > 10 * MPC;
  const distant = !desOnly && 10 ** cam.log > 4800 * MPC;
  const [qs, setQs] = useState<ReturnType<typeof positions>>(),
    [minZ, filterZ] = useState(3),
    [missing, setMissing] = useState(false);
  useEffect(() => {
    if ((!distant && !horizon) || qs) return;
    const controller = new AbortController();
    setMissing(false);
    loadQuasars(controller.signal)
      .then((rows) => {
        if (!controller.signal.aborted) setQs(rows);
      })
      .catch(() => {
        if (!controller.signal.aborted) setMissing(true);
      });
    return () => controller.abort();
  }, [distant, horizon, qs]);
  const quasars = useMemo(
    () => qs?.filter((q) => q.z >= minZ) ?? [],
    [qs, minZ],
  );
  const fixed = useMemo(() => buildLayers(catalog), [catalog]);
  const base = useMemo(
    () => ({
      ...fixed,
      des: des?.bin === slice ? des : undefined,
      clusters: overlay ? clusterMarks : [],
      galaxies: desOnly ? [] : galaxies,
      deep: desOnly ? new Float32Array() : fixed.deep,
      quasars: desOnly ? [] : quasars,
      marks: [...motion.marks, ...fixed.marks.slice(motion.marks.length)],
    }),
    [
      fixed,
      galaxies,
      motion.marks,
      quasars,
      overlay,
      clusterMarks,
      des,
      slice,
      desOnly,
    ],
  );
  const layers = useMemo(() => {
      const current =
        clusterMarks.find((m) => m.name === cam.selected) ?? point;
      return current ? { ...base, marks: [current, ...base.marks] } : base;
    }, [base, point, cam.selected, clusterMarks]),
    ref = useRef<HTMLCanvasElement>(null),
    hits = useRef<Hit[]>([]),
    frame = useRef(0),
    pointer = useRef<{ x: number; y: number; moved: boolean } | null>(null),
    input = useRef<HTMLInputElement>(null);
  const width = 10 ** cam.log,
    selected = layers.marks.find((m) => m.name === cam.selected);
  const stop = () => cancelAnimationFrame(frame.current);
  useEffect(() => {
    const abort = new AbortController();
    fetch(indexed ? "/cache/spatial.json" : "/cache/atlas.json", {
      signal: abort.signal,
    })
      .then((r) => r.json())
      .then((x: Catalog) => {
        if (
          !x.deep?.data?.length ||
          !x.group?.data?.length ||
          !x.hip?.data?.length ||
          !x.galaxies?.data?.length
        )
          throw Error();
        if (!abort.signal.aborted) {
          load(x);
          fail(false);
        }
      })
      .catch(() => {
        if (!abort.signal.aborted) {
          if (indexed) indexMode(false);
          else fail(true);
        }
      });
    return () => {
      abort.abort();
      stop();
    };
  }, [indexed]);
  useEffect(() => {
    const redraw = () => {
      if (ref.current && !document.hidden)
        hits.current = draw(ref.current, drawCam, layers);
    };
    redraw();
    window.addEventListener("resize", redraw);
    document.addEventListener("visibilitychange", redraw);
    return () => {
      window.removeEventListener("resize", redraw);
      document.removeEventListener("visibilitychange", redraw);
    };
  }, [cam, layers]);
  function openSlice(bin: number) {
    setSlice(bin);
    inspect(null);
    const d = bin < 0 ? 1900 : distanceAt((bin + 6.5) / 40).mpc;
    fly(
      Math.log10((bin < 0 ? 5700 : 2.22 * d) * MPC),
      undefined,
      direction(35, -34).multiplyScalar(d * 0.65 * MPC),
    );
  }
  function fly(log: number, mark?: Mark, focus?: Mark["pos"]) {
    stop();
    toggle(false);
    search("");
    explain(false);
    const center = focus ?? mark?.pos ?? centerFor(log);
    const dest = {
      ...cam,
      center,
      log,
      selected: mark?.name ?? "",
      slab: 1.35,
    };
    if (reduced) {
      set(dest);
      return;
    }
    const startTime = performance.now(),
      duration = clamp(Math.abs(cam.log - log) * 210, 750, 4200);
    const bridge = Math.max(
      log,
      cam.log,
      Math.log10(Math.max(1e-20, cam.center.distanceTo(center) * 2.4)),
    );
    const displaced =
      !!focus ||
      !!mark ||
      ((!!cam.selected || slice !== null) &&
        cam.center.distanceTo(centerFor(cam.log)) > 10 ** cam.log * 0.01);
    const tick = (now: number) => {
      const u = clamp((now - startTime) / duration, 0, 1),
        p = u * u * (3 - 2 * u);
      if (u >= 1) {
        set(dest);
        return;
      }
      const z = displaced
        ? p < 0.4
          ? cam.log + ((bridge - cam.log) * p) / 0.4
          : p < 0.6
            ? bridge
            : bridge + ((log - bridge) * (p - 0.6)) / 0.4
        : cam.log + (log - cam.log) * p;
      // Travel between separated targets only once both fit the current field.
      const shift = clamp((p - 0.4) * 5, 0, 1);
      const centerAt = displaced
        ? cam.center.clone().lerp(center, shift * shift * (3 - 2 * shift))
        : centerFor(z);
      set({ ...dest, log: z, center: centerAt, selected: "" });
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }
  const go = (m: Mark) => fly(Math.log10(m.span), m);
  const zoom = (delta: number) => {
    stop();
    set((a) => {
      const log = clamp(a.log + delta, minLog, maxLog);
      return {
        ...a,
        log,
        selected: a.selected === "Europa" ? "" : a.selected,
        center:
          (a.selected && a.selected !== "Europa") ||
          (desOnly && 10 ** log > 10 * MPC)
            ? a.center
            : centerFor(log),
      };
    });
  };
  useEffect(() => {
    const key = (e: KeyboardEvent) => {
      if (coneOpen) {
        if (e.key === "Escape") openCone(false);
        return;
      }
      if (desOpen) {
        if (e.key === "Escape") openDes(false);
        return;
      }
      if (clusterId) {
        if (e.key === "Escape") openClusters("");
        return;
      }
      if (voids) {
        if (e.key === "Escape") showVoids(false);
        return;
      }
      if (sky) {
        if (e.key === "Escape") showSky(false);
        return;
      }
      if (horizon) {
        if (e.key === "Escape") showHorizon(false);
        return;
      }
      if (lens) {
        if (e.key === "Escape") showLens(false);
        return;
      }
      if (field) {
        if (e.key === "Escape") showField(false);
        return;
      }
      if (album) {
        if (e.key === "Escape") showAlbum("");
        return;
      }
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      if (e.key === "Escape") {
        if (open) toggle(false);
        else if (notes) explain(false);
        else exit();
        return;
      }
      if (e.target instanceof HTMLInputElement) return;
      if (e.key === "/") {
        e.preventDefault();
        toggle(true);
        requestAnimationFrame(() => input.current?.focus());
      }
      if (e.key === "+" || e.key === "=") zoom(-0.15);
      if (e.key === "-") zoom(0.15);
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        stop();
        set((a) => ({
          ...a,
          yaw: a.yaw + (e.key === "ArrowLeft" ? -0.15 : 0.15),
        }));
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  const region = desOnly
    ? "Dark Energy Survey"
    : distant
      ? "Distant quasars"
      : width < 1000 * AU
        ? "Solar system"
        : width < 3
          ? "Oort Cloud"
          : width < 2200
            ? "Nearby stars"
            : width < 1.2e6
              ? "Milky Way"
              : width < 1.6e7
                ? "Local Group"
                : width < 500 * MPC
                  ? "Nearby universe"
                  : "Cosmic web";
  const description = desOnly
    ? "redMaGiC · Edges follow the sky footprint and redshift selection."
    : distant
      ? missing
        ? "Run npm run data:quasars to restore this catalog"
        : qs
          ? "DR16Q · " +
            quasars.length.toLocaleString("en-US") +
            " quasars · survey gaps and redshift cuts shape this view"
          : "Loading SDSS DR16Q…"
      : width < 1000 * AU
        ? "JPL Horizons · " + motion.date + " · enlarged markers"
        : width < 3
          ? "Hypothetical reservoir · illustrative distance limits"
          : width < 2200
            ? "Hipparcos · parallax sample within 100 pc · J1991.25"
            : width < 1.2e6
              ? "Schematic disk · cataloged companions"
              : width < 1.6e7
                ? "Nearby galaxies · heliocentric distances"
                : width > 240 * MPC
                  ? "2MRS + 2dFGRS · blue wedges show survey coverage"
                  : "2MRS · redshift-space reconstruction";
  const label = selected?.name ?? region;
  const albumId = [599, 502, ...planetFrames.map((x) => x.targetNaifId)].find(
    (id) => targetNames.get(id) === selected?.name,
  );
  const lookupId = /^des\s*([0-9]+)$/i.exec(query.trim())?.[1];
  const [lookupStatus, reportSearch] = useState("");
  const lookupController = useRef<AbortController | undefined>(undefined);
  useEffect(() => {
    reportSearch("");
    return () => lookupController.current?.abort();
  }, [query, open]);
  function visitDes(m: Mark, bin: number) {
    includeSurveys(false);
    setSlice(bin);
    inspect(m);
    go(m);
  }
  async function searchDes() {
    lookupController.current?.abort();
    const ctrl = (lookupController.current = new AbortController());
    reportSearch("Checking DES Y3…");
    try {
      const hit = await findDes(Number(lookupId), ctrl.signal);
      if (ctrl.signal.aborted) return;
      if (!hit) {
        reportSearch("ID absent from the positive-weight DES Y3 sample.");
        return;
      }
      if (hit.data.bin !== slice) pendingDes.current = hit.data;
      else {
        layer(hit.data);
        setDesError(false);
      }
      visitDes(hit.mark, hit.data.bin);
    } catch {
      if (!ctrl.signal.aborted)
        reportSearch("DES lookup unavailable. Run npm run data:des-space.");
    }
  }
  const match = layers.marks.filter((m) =>
    (m.name + " " + m.kind)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .includes(
        query
          .toLowerCase()
          .normalize("NFD")
          .replace(/[\u0300-\u036f]/g, ""),
      ),
  );
  return (
    <div className="atlas">
      {coneOpen && (
        <DesCone
          close={() => openCone(false)}
          visit={(hit) => {
            openCone(false);
            if (hit.data.bin !== slice) pendingDes.current = hit.data;
            else {
              layer(hit.data);
              setDesError(false);
            }
            visitDes(hit.mark, hit.data.bin);
          }}
        />
      )}
      {desOpen && (
        <DesExplorer
          close={() => openDes(false)}
          microwave={() => {
            openDes(false);
            showSky("cold");
          }}
          visit={(g, bin) => {
            openDes(false);
            visitDes(desMark(g[0], g[1], g[2], g[3], g[4]), bin);
          }}
        />
      )}
      {clusterId && (
        <ClusterBrowser
          initial={clusterId}
          catalog={clusterData}
          error={clusterError}
          close={() => openClusters("")}
          visit={(mark) => {
            openClusters("");
            overlayClusters(true);
            inspect(null);
            go(mark);
          }}
        />
      )}
      {voids && (
        <VoidExplorer initial={voidTarget} close={() => showVoids(false)} />
      )}
      {sky && (
        <Microwave
          sightline={typeof sky === "object" ? sky : undefined}
          cold={sky === "cold"}
          fromHorizon={!!horizon}
          close={() => showSky(false)}
        />
      )}
      {lens && (
        <div inert={!!horizon}>
          <Lens
            close={() => showLens(false)}
            trace={(source) => {
              traceField(source);
              showHorizon(true);
            }}
          />
        </div>
      )}
      {field && (
        <div inert={!!horizon}>
          <Field
            close={() => showField(false)}
            trace={(source) => {
              traceField(source);
              showHorizon(true);
            }}
          />
        </div>
      )}
      {horizon && (
        <div inert={!!sky}>
          <Horizon
            startVolume={horizon === "volume"}
            fromField={field}
            fromLens={lens}
            rows={qs}
            missing={missing}
            close={() => showHorizon(false)}
            openSky={(target) => showSky(target ?? true)}
            source={
              field || lens
                ? fieldSource
                : selected?.redshift !== undefined
                  ? { name: selected.name, z: selected.redshift }
                  : undefined
            }
          />
        </div>
      )}
      <div
        className="atlasWorld"
        inert={
          lens ||
          coneOpen ||
          desOpen ||
          !!clusterId ||
          !!sky ||
          !!horizon ||
          field ||
          voids
        }
      >
        {album && (
          <Collection initialTarget={album} onClose={() => showAlbum("")} />
        )}
        <canvas
          ref={ref}
          role="img"
          aria-label={
            region +
            ", " +
            format(width) +
            " across. Drag to rotate, scroll to zoom."
          }
          onWheel={(e) => {
            if (!e.ctrlKey && !e.metaKey)
              zoom(clamp(e.deltaY * 0.0014, -0.38, 0.38));
          }}
          onPointerDown={(e) => {
            stop();
            e.currentTarget.setPointerCapture(e.pointerId);
            pointer.current = { x: e.clientX, y: e.clientY, moved: false };
          }}
          onPointerMove={(e) => {
            const p = pointer.current;
            if (!p) return;
            if (Math.hypot(p.x - e.clientX, p.y - e.clientY) > 3)
              p.moved = true;
            if (!p.moved) return;
            set((a) => ({
              ...a,
              yaw: a.yaw - e.movementX * 0.005,
              tilt: clamp(a.tilt + e.movementY * 0.005, -1.56, 1.56),
            }));
          }}
          onPointerCancel={() => (pointer.current = null)}
          onPointerUp={(e) => {
            if (pointer.current && !pointer.current.moved) {
              let hit: Hit | undefined,
                best = 13;
              for (const h of hits.current) {
                const d = Math.hypot(h.x - e.clientX, h.y - e.clientY);
                if (d < best && (!h.mark.cluster || d < 7)) {
                  best = d;
                  hit = h;
                }
              }
              if (hit) go(hit.mark);
              else if (data) {
                const sampled = pickSurvey(
                  base,
                  data,
                  cam,
                  e.currentTarget.clientWidth,
                  e.currentTarget.clientHeight,
                  e.clientX,
                  e.clientY,
                );
                if (sampled) {
                  inspect(sampled);
                  set((a) => ({ ...a, selected: sampled.name }));
                }
              }
            }
            pointer.current = null;
          }}
        />
        <div className="atlasTop">
          <div>
            <small>THE OBSERVATORY &nbsp; / &nbsp; ATLAS</small>
            <h1>{label}</h1>
            <p>{description}</p>
            {slice !== null && (
              <div className="desStrip">
                <button
                  onClick={() => {
                    stop();
                    openCone(true);
                  }}
                >
                  Light cone ↗
                </button>
                <button
                  onClick={() => {
                    stop();
                    openDes(true);
                  }}
                >
                  Cold Spot field ↗
                </button>
                <label>
                  DES Y3{" "}
                  <select
                    aria-label="DES 3D slice"
                    value={slice}
                    onChange={(e) => {
                      openSlice(+e.target.value);
                    }}
                  >
                    <option value={-1}>100,000 galaxy preview</option>
                    {Array.from({ length: 30 }, (_, i) => (
                      <option value={i} key={i}>
                        {bounds(i)}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  onClick={() => {
                    setSlice(null);
                    if (point?.desError) {
                      inspect(null);
                      set((c) => ({ ...c, selected: "" }));
                    }
                  }}
                >
                  Hide DES
                </button>
                <button
                  aria-pressed={blend}
                  onClick={() => includeSurveys(!blend)}
                >
                  {blend ? "DES only" : "Overlay surveys"}
                </button>
                <p>
                  {desError
                    ? "Run npm run data:des-space"
                    : !base.des
                      ? "Loading redMaGiC…"
                      : width <= 10 * MPC
                        ? "Zoom out to see DES"
                        : base.des.count.toLocaleString("en-US") +
                          " loaded · photometric distances"}
                </p>
                <span>● 0.15–0.65</span>　
                <span>● 0.65–0.90 · brighter sample</span>
              </div>
            )}
            {overlay && width >= 10 * MPC && (
              <div className="redshift">
                <span style={{ color: "#80dfdd" }}>◯ MCXC</span>　
                <span style={{ color: "#ffb568" }}>○ PSZ2</span>　
                <button onClick={() => overlayClusters(false)}>
                  Hide clusters
                </button>
              </div>
            )}
            {distant && qs && (
              <div className="redshift">
                <label>
                  Minimum redshift{" "}
                  <input
                    type="range"
                    min="3"
                    max="6.9"
                    step="0.1"
                    value={minZ}
                    onChange={(e) => {
                      filterZ(+e.target.value);
                      inspect(null);
                      set((a) => ({ ...a, selected: "" }));
                    }}
                  />{" "}
                  {minZ.toFixed(1)}
                </label>
                <p>
                  At least {distanceAt(minZ).gyr.toFixed(2)} billion years ago
                </p>
                <p>
                  <span style={{ color: "#c5acff" }}>● 3 ≤ z &lt; 4</span>　
                  <span style={{ color: "#ff927b" }}>● 4 ≤ z &lt; 5</span>　
                  <span style={{ color: "#ffe5a2" }}>● z ≥ 5</span>
                </p>
              </div>
            )}
            {!desOnly && !distant && width > 7e6 && data && (
              <p>2MRS · {status}</p>
            )}
          </div>
          <div className="atlasTools">
            {local && motion.controls}
            <button
              onClick={() => {
                toggle(!open);
                explain(false);
                requestAnimationFrame(() => input.current?.focus());
              }}
            >
              Search /
            </button>
            <button
              onClick={() => {
                explain(!notes);
                toggle(false);
              }}
            >
              Data & limits
            </button>
            <button onClick={exit}>← Journey</button>
          </div>
        </div>
        {open && (
          <div className="atlasPanel">
            <input
              type="search"
              aria-label="Search destinations"
              ref={input}
              placeholder="Name or DES 363359377"
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  if (lookupId) void searchDes();
                  else if (match.length) go(match[0]);
                }
              }}
            />
            {lookupId ? (
              <>
                <button onClick={searchDes}>
                  Find DES {lookupId}
                  <small>All 30 photometric slices</small>
                </button>
                <p role="status">{lookupStatus}</p>
              </>
            ) : match.length ? (
              match.map((m) => (
                <button key={m.name} onClick={() => go(m)}>
                  {m.name}
                  <small>{m.kind}</small>
                </button>
              ))
            ) : (
              <p>No catalog match</p>
            )}
          </div>
        )}
        {notes && (
          <div className="atlasPanel">
            <h2>How to read this map</h2>
            <button onClick={() => indexMode(!indexed)}>
              {indexed ? "Use original catalog" : "Use spatial tiles"}
            </button>
            <p>
              SDSS DR16Q uses catalog redshifts from 3 to 7 with no extra
              quality cuts. The hollow center comes from the redshift selection.
              Lookback time and comoving distance assume flat ΛCDM with H₀ = 70
              km/s/Mpc and Ωₘ = 0.3. The microwave map shows directions on our
              sky.
            </p>
            <p>
              The 2MRS preview samples every sixteenth row in spatial order.
              After movement stops, visible regions load at full detail. Tile
              counts include off-screen rows. A validated angular completeness
              mask is still pending.
            </p>
            <p>
              Positions are projected orthographically. The bar measures a
              transverse span. Marker sizes and brightness aid visibility. Drag
              to rotate. Select a dot, search by name or choose a scale below.
            </p>
            <p>
              The solar snapshot is geometric. Star distances invert measured
              parallaxes without propagating motion. The Milky Way disk is an
              illustration. Nearby galaxy distances come from a separate
              catalog.
            </p>
            <p>
              Amber and pale points show 2MRS galaxies with cz ≥ 1,000 km/s.
              Blue wedges show 2dFGRS best spectra at redshifts 0.08–0.30 with
              quality ≥ 3. The surveys can overlap. Each point is a catalog
              entry, not a unique galaxy count. Distances assume flat ΛCDM, H₀ =
              70 km/s/Mpc, Ωₘ = 0.3. Local motions distort positions. Selection,
              dust and survey depth create gaps. These gaps alone do not
              establish voids.
            </p>
            <p>
              Dashed blue circles show projections of approximate spherical
              fits. Superclusters are marked by reference locations. No exact
              edges are implied.
            </p>
            {sources.map(([name, url]) => (
              <p key={name}>
                <a href={url} target="_blank" rel="noreferrer">
                  {name} ↗
                </a>
              </p>
            ))}
            <button onClick={() => explain(false)}>Close</button>
          </div>
        )}
        <div className="atlasInfo">
          {error ? (
            <p>
              Local surveys missing. Run npm run data:atlas and reopen the
              atlas.
            </p>
          ) : !data ? (
            <p>Loading local surveys…</p>
          ) : null}
          {selected && (
            <>
              <small>{selected.kind}</small>
              {(selected.cluster || selected.name === "Shapley") && (
                <button
                  onClick={() => {
                    stop();
                    openClusters(
                      selected.cluster ? selected.name : "MCXC J1327.9-3130",
                    );
                  }}
                >
                  Compare cluster measurements ↗
                </button>
              )}
              {(selected.name === "Boötes Void" ||
                selected.name === "Eridanus") && (
                <button
                  onClick={() => {
                    stop();
                    aimVoid(selected.name);
                    showVoids(true);
                  }}
                >
                  Check SDSS coverage ↗
                </button>
              )}
              {selected.name === "Eridanus" && (
                <button
                  onClick={() => {
                    stop();
                    showSky("cold");
                  }}
                >
                  Inspect Cold Spot ↗
                </button>
              )}
              {selected.name === "Eridanus" && (
                <button
                  onClick={() => {
                    stop();
                    openDes(true);
                  }}
                >
                  DES sightline ↗
                </button>
              )}
              {selected.desError !== undefined && (
                <button onClick={() => go(selected)}>Center galaxy ↗</button>
              )}
              {selected.redshift !== undefined && (
                <button
                  onClick={() => {
                    stop();
                    showHorizon(true);
                  }}
                >
                  Trace light through time ↗
                </button>
              )}
              {albumId && (
                <button
                  className="album"
                  onClick={() => showAlbum(String(albumId))}
                >
                  View {selected.name} imagery ↗
                </button>
              )}
              <p>
                {selected.note}{" "}
                <a href={selected.url} target="_blank" rel="noreferrer">
                  Source ↗
                </a>
              </p>
            </>
          )}
          {!selected && distant && (
            <p>
              Select a quasar for its redshift, lookback time and comoving
              distance. The central gap comes from the redshift cut.
            </p>
          )}
          {!selected && !distant && width > 1.6e7 && (
            <p>
              Select a galaxy to inspect its redshift. Change the depth to
              isolate a slice.
            </p>
          )}
          {!selected && width <= 1.6e7 && (
            <p>
              Drag to rotate · Scroll to change scale · Select a point to visit
            </p>
          )}
        </div>
        <div className="atlasScale">
          <div>{format(width * 0.12)}</div>
          <div className="scaleLine" />
        </div>
        <div className="atlasBar">
          <div className="atlasRow">
            <button aria-label="Zoom in" onClick={() => zoom(-0.25)}>
              +
            </button>
            <span>{format(width)} across</span>
            <button aria-label="Zoom out" onClick={() => zoom(0.25)}>
              −
            </button>
            <input
              aria-label="Atlas scale"
              type="range"
              min={minLog}
              max={maxLog}
              step=".001"
              value={cam.log}
              onChange={(e) => {
                stop();
                const log = +e.target.value;
                set({
                  ...cam,
                  log,
                  selected: "",
                  center:
                    desOnly && 10 ** log > 10 * MPC
                      ? cam.center
                      : centerFor(log),
                });
              }}
            />
            {width > 7e6 && (
              <label>
                Depth{" "}
                <input
                  aria-label="Slice depth"
                  type="range"
                  min=".03"
                  max="2"
                  step=".01"
                  value={cam.slab}
                  onChange={(e) => {
                    stop();
                    set({ ...cam, slab: +e.target.value });
                  }}
                />
                {format(width * cam.slab)}
              </label>
            )}
          </div>
          <nav>
            {stops.map(([name, size]) => (
              <button
                className={
                  Math.abs(Math.log10(size) - cam.log) < 0.08 ? "active" : ""
                }
                key={name}
                onClick={() => {
                  setSlice(null);
                  inspect(null);
                  fly(Math.log10(size));
                }}
              >
                {name}
              </button>
            ))}
          </nav>
          <nav className="deep">
            <small>VISIT</small>
            <button
              onClick={() => {
                stop();
                openClusters(
                  selected?.cluster ? selected.name : "MCXC J1327.9-3130",
                );
              }}
            >
              Galaxy clusters
            </button>
            <button
              onClick={() => {
                includeSurveys(false);
                openSlice(-1);
              }}
            >
              DES galaxies
            </button>
            <button
              onClick={() => {
                stop();
                aimVoid("");
                showVoids(true);
              }}
            >
              Void catalogs
            </button>
            <button
              onClick={() => {
                stop();
                showField(true);
              }}
            >
              Deep field
            </button>
            <button
              onClick={() => {
                stop();
                showLens(true);
              }}
            >
              Gravitational lens
            </button>
            <button
              onClick={() => {
                stop();
                showHorizon(true);
              }}
            >
              Observable universe
            </button>
            <button
              onClick={() => {
                stop();
                changeHorizon("volume");
              }}
            >
              Universe in 3D
            </button>
            <button
              onClick={() => {
                stop();
                openCone(true);
              }}
            >
              DES light cone
            </button>
            <button
              onClick={() => {
                stop();
                showSky(true);
              }}
            >
              Microwave sky
            </button>
            {layers.marks
              .filter((m) =>
                [
                  "Andromeda",
                  "Laniakea",
                  "Shapley",
                  "Boötes Void",
                  "Eridanus",
                ].includes(m.name),
              )
              .map((m) => (
                <button key={m.name} onClick={() => go(m)}>
                  {m.name === "Eridanus"
                    ? "Eridanus supervoid"
                    : m.name === "Shapley"
                      ? "Shapley supercluster"
                      : m.name}
                </button>
              ))}
          </nav>
        </div>
      </div>
    </div>
  );
}
