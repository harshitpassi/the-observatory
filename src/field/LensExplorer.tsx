import { useEffect, useMemo, useRef, useState } from "react";
import jwst from "../../reports/uncover.json";
import info from "../../reports/lens.json";
import { read } from "./resource";
import {
  type LensData,
  type Arc,
  families,
  efficiency,
  projectSource,
  determinant,
  magnificationGrid,
} from "./lensModel";
import "./lens.css";

type Props = {
  close: () => void;
  trace: (source: { name: string; z: number }) => void;
};
type Scene = {
  data: LensData;
  image: HTMLImageElement;
  depth: HTMLImageElement;
  grid: Float32Array;
};
async function load(signal: AbortSignal, base?: LensData) {
  const json = async (key: string) =>
    JSON.parse(new TextDecoder().decode(await read(key, "json", signal)));
  const data: LensData = base ?? (await json(info.key));
  const alt:
    | {
        weights: Record<string, number[]>;
        bands: LensData["bands"];
        image: string;
        depth: string;
      }
    | undefined = base ? await json(jwst.key) : undefined;
  const selected =
    alt && base
      ? {
          ...data,
          image: alt.image,
          depth: alt.depth,
          bands: alt.bands,
          model: data.uncover,
          rows: data.rows.map((a) => ({
            ...a,
            ...a.uncover,
            weights: alt.weights[a.id],
          })),
        }
      : data;

  async function picture(key: string, ext: string) {
    const url = URL.createObjectURL(new Blob([await read(key, ext, signal)]));

    const im = new Image();
    try {
      im.src = url;
      await im.decode();
      return im;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
  const [image, depth, encoded] = await Promise.all([
    picture(selected.image, "jpg"),
    picture(selected.depth, "png"),
    json(selected.model.key),
  ]);
  const bytes = Uint8Array.from(atob(encoded), (v) => v.charCodeAt(0));
  if (
    bytes.length !== 8 * selected.model.width * selected.model.height ||
    data.rows.length !== info.images ||
    families(data.rows).size !== info.groups
  )
    throw Error("Damaged lens products");
  return { data: selected, image, depth, grid: new Float32Array(bytes.buffer) };
}
export function Lens({ close, trace }: Props) {
  const [scene, set] = useState<Scene>(),
    [failed, fail] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal)
      .then((v) => {
        if (!ctrl.signal.aborted) set(v);
      })
      .catch(() => {
        if (ctrl.signal.aborted) return;
        ctrl.abort();
        fail(true);
      });
    return () => ctrl.abort();
  }, []);
  return (
    <div
      role="dialog"
      aria-label="Abell 2744 gravitational lens"
      aria-modal="true"
      className="lensView"
    >
      <header>
        <div>
          <small>HUBBLE + WEBB　 /　 ABELL 2744　 /　 z ≈ 0.31</small>
          <h1>One source, many images</h1>
        </div>
        <button autoFocus onClick={close}>
          ← Cosmic atlas
        </button>
      </header>
      {failed ? (
        <p role="alert">
          Lens data missing or damaged. Run npm run data:lens and reopen.
        </p>
      ) : scene ? (
        <Viewer scene={scene} trace={trace} />
      ) : (
        <p role="status">Checking Hubble images, weights and lens model…</p>
      )}
    </div>
  );
}

const fmt = (v: number, d = 2) => v.toFixed(d);
const qualities: Record<number, string> = {
  1: "tentative",
  2: "likely",
  3: "secure",
  9: "single emission line",
};
const colors = ["#ffe1a1", "#79ece0", "#ffa5bb", "#afbdff", "#ecacff"];
function Stamp({ scene, arc, name }: { scene: Scene; arc: Arc; name: string }) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const c = ref.current?.getContext("2d");
    if (!c) return;
    c.drawImage(scene.image, arc.x - 80, arc.y - 80, 160, 160, 0, 0, 160, 160);
    c.strokeStyle = "#fff9";
    c.lineWidth = 1;
    c.beginPath();
    c.arc(80, 80, 13, 0, 2 * Math.PI);
    c.stroke();
  }, [arc, scene]);
  return (
    <canvas
      ref={ref}
      width={160}
      height={160}
      aria-label={name + " image " + arc.id}
    />
  );
}
function Viewer({ scene, trace }: { scene: Scene; trace: Props["trace"] }) {
  const [otherScene, loaded] = useState<Scene>(),
    [unavailable, unavailableWebb] = useState(false);
  const [divider, move] = useState(50);
  const [webb, useWebb] = useState(false),
    [modern, useModern] = useState(false);
  useEffect(() => {
    const ctrl = new AbortController();
    load(ctrl.signal, scene.data)
      .then((s) => {
        if (!ctrl.signal.aborted) loaded(s);
      })
      .catch(() => {
        if (!ctrl.signal.aborted) unavailableWebb(true);
      });
    return () => ctrl.abort();
  }, [scene]);
  const observation = webb && otherScene ? otherScene : scene;
  const { image, depth } = observation;
  const lens = modern && otherScene ? otherScene : scene;
  const grid = lens.grid;
  const data = useMemo(
    () => ({
      ...lens.data,
      bands: observation.data.bands,
      rows: lens.data.rows.map((a, i) => ({
        ...a,
        weights: observation.data.rows[i].weights,
      })),
    }),
    [lens, observation],
  );
  const instrument = webb ? "Webb" : "Hubble";
  const modelName = modern ? "UNCOVER v2.0" : "CATS v4.1";
  const groups = useMemo(() => families(data.rows), [data]);
  const [id, select] = useState("1.1a"),
    [mode, change] = useState(0),
    [zoom, focus] = useState(1),
    [fraction, shift] = useState(0),
    [trial, assume] = useState(3),
    [markers, mark] = useState(true);
  const arc = data.rows.find((r) => r.id === id)!;
  const group = groups.get(arc.source)!;
  const z = arc.z ?? trial,
    q = efficiency(z, data.model.zl);
  const model = projectSource(group, q);
  const maximum =
    Math.max(
      0.1,
      ...model.points.map((p) => Math.hypot(p.x - model.x, p.y - model.y)),
    ) * 1.2;
  const mag = useMemo(() => {
    if (mode !== 2) return;
    const c = document.createElement("canvas");
    c.width = data.model.width;
    c.height = data.model.height;
    const ctx = c.getContext("2d")!;
    const result = ctx.createImageData(c.width, c.height);
    result.data.set(magnificationGrid(grid, q));
    ctx.putImageData(result, 0, 0);
    return c;
  }, [mode, grid, q, data]);
  const map = useRef<HTMLCanvasElement>(null);
  const size = 900;
  // Use a common fit so changing models leaves measured directions stationary.
  const positions = scene.data.rows
    .filter((r) => r.source === arc.source)
    .flatMap((r) => [
      [r.x, r.y],
      ...[r, r.uncover].map((p, i) => {
        const ratio = efficiency(
          z,
          i ? scene.data.uncover.zl : scene.data.model.zl,
        );
        return [r.x + p.dx * ratio, r.y + p.dy * ratio];
      }),
    ]);
  const xs = positions.map((p) => p[0]),
    ys = positions.map((p) => p[1]);
  const mid = (v: number[]) => (Math.min(...v) + Math.max(...v)) / 2;
  const span =
    zoom === 0
      ? data.height
      : zoom === 2
        ? 390
        : Math.max(
            600,
            ...[xs, ys].map((v) => 1.28 * (Math.max(...v) - Math.min(...v))),
          );
  const scale = size / span;
  const x0 =
    (zoom === 0 ? data.width / 2 : zoom === 1 ? mid(xs) : arc.x) - span / 2;
  const y0 =
    (zoom === 0 ? data.height / 2 : zoom === 1 ? mid(ys) : arc.y) - span / 2;
  function pick(r: Arc) {
    if (r.source !== arc.source) {
      shift(0);
      assume(3);
    }
    select(r.id);
  }
  useEffect(() => {
    const c = map.current?.getContext("2d");
    if (!c) return;
    c.fillStyle = "#060b12";
    c.fillRect(0, 0, size, size);
    c.globalAlpha = 1 - fraction * 0.0065;
    c.drawImage(
      mag ?? (mode === 1 ? depth : image),
      -x0 * scale,
      -y0 * scale,
      data.width * scale,
      data.height * scale,
    );
    if (mode === 3 && otherScene) {
      c.save();
      const boundary = (divider * size) / 100;
      c.beginPath();
      c.rect(0, 0, boundary, size);
      c.clip();
      c.globalAlpha = 1;
      c.fillStyle = "#060b12";
      c.fillRect(0, 0, size, size);
      c.globalAlpha = 1 - fraction * 0.0065;
      c.drawImage(
        scene.image,
        -x0 * scale,
        -y0 * scale,
        data.width * scale,
        data.height * scale,
      );
      c.restore();
      c.globalAlpha = 1;
      c.fillStyle = "#ebe6d5";
      c.fillRect(boundary - 1, 0, 2, size);
    }
    c.globalAlpha = 1;
    const circle = (x: number, y: number, r: number, color: string) => {
      c.beginPath();
      c.arc(x, y, r, 0, Math.PI * 2);
      c.strokeStyle = "#000b";
      c.lineWidth = 5;
      c.stroke();
      c.lineWidth = 2;
      c.strokeStyle = color;
      c.stroke();
    };
    if (markers)
      for (const r of data.rows) {
        if (r.source !== arc.source)
          circle(
            (r.x - x0) * scale,
            (r.y - y0) * scale,
            zoom ? 5 : 4,
            "#cce9ff80",
          );
      }
    c.font = "bold 19px system-ui";
    const occupied = group.map((a) => [
      (a.x - x0) * scale - 18,
      (a.y - y0) * scale - 18,
      36,
      36,
    ]);
    group.forEach((a, i) => {
      const x = (a.x - x0) * scale,
        y = (a.y - y0) * scale;
      const bx = x + (a.dx * q * scale * fraction) / 100,
        by = y + (a.dy * q * scale * fraction) / 100;
      const color = colors[i];
      if (fraction) {
        c.beginPath();
        c.moveTo(x, y);
        c.lineTo(bx, by);
        c.strokeStyle = color;
        c.lineWidth = 1.6;
        c.setLineDash([7, 5]);
        c.stroke();
        c.setLineDash([]);
        c.beginPath();
        c.arc(bx, by, 5, 0, Math.PI * 2);
        c.fillStyle = color;
        c.fill();
      }
      circle(x, y, id === a.id ? 17 : 11, color);
      c.strokeStyle = "#000";
      c.lineWidth = 4;
      if (x < 0 || y < 0 || x > size || y > size) return;
      const width = c.measureText(a.id).width + 8;
      const candidates = [
        [x + 19, y - 13],
        [x - width - 19, y - 13],
        [x + 19, y + 28],
        [x - width - 19, y + 28],
        [x - width / 2, y - 26],
        [x - width / 2, y + 43],
      ];
      const [tx, ty] =
        candidates.find(
          ([left, base]) =>
            left > 4 &&
            base > 25 &&
            base < size - 6 &&
            left + width < size - 4 &&
            !occupied.some(
              ([u, v, w, h]) =>
                left < u + w &&
                left + width > u &&
                base - 21 < v + h &&
                base + 6 > v,
            ),
        ) ?? candidates[0];
      occupied.push([tx, ty - 21, width, 27]);
      c.strokeText(a.id, tx, ty);
      c.fillStyle = color;
      c.fillText(a.id, tx, ty);
    });
    const bar = zoom === 0 ? 60 : zoom === 1 ? 5 : 2;
    c.fillStyle = "#02060bb0";
    c.fillRect(14, 848, (bar / 0.06) * scale + 85, 37);
    c.fillStyle = "#fff";
    c.fillRect(27, 866, (bar / 0.06) * scale, 2);
    c.fillText(bar + "″", 40 + (bar / 0.06) * scale, 873);
    c.fillText("N ↑   E ←", 24, 37);
  }, [
    id,
    mode,
    zoom,
    fraction,
    markers,
    divider,
    otherScene,
    scene,
    mag,
    image,
    depth,
    x0,
    y0,
    q,
    group,
    data,
    scale,
    arc,
  ]);
  const det = determinant(arc.kappa, arc.gamma, q);
  const catalog = [...groups.entries()];
  const index = catalog.findIndex(([key]) => key === arc.source);
  const other = (d: number) =>
    pick(catalog[(index + d + catalog.length) % catalog.length][1][0]);
  return (
    <div className="lensColumns">
      <section>
        <div className="lensTools">
          <button
            aria-pressed={!webb && mode === 0}
            onClick={() => {
              useWebb(false);
              change(0);
            }}
          >
            Hubble
          </button>
          <button
            disabled={!otherScene}
            aria-pressed={webb && mode === 0}
            onClick={() => {
              useWebb(true);
              change(0);
            }}
          >
            Webb
          </button>
          <button
            disabled={!otherScene}
            aria-pressed={mode === 3}
            onClick={() => {
              useWebb(true);
              change(3);
            }}
          >
            Split view
          </button>
          {["Relative weight", "Magnification"].map((v, i) => (
            <button
              key={v}
              aria-pressed={mode === i + 1}
              onClick={() => change(i + 1)}
            >
              {v}
            </button>
          ))}
          <button aria-pressed={markers} onClick={() => mark(!markers)}>
            Other images
          </button>
        </div>
        {mode === 3 && (
          <label className="lensSlide">
            Hubble
            <input
              type="range"
              value={divider}
              onChange={(e) => move(+e.target.value)}
              min="0"
              max="100"
              aria-label="Hubble and Webb divider"
            />
            Webb
          </label>
        )}
        <canvas
          ref={map}
          width={size}
          height={size}
          aria-label="Abell 2744 image plane"
          onClick={(e) => {
            const rect = e.currentTarget.getBoundingClientRect();
            const u = ((e.clientX - rect.left) * size) / rect.width,
              v = ((e.clientY - rect.top) * size) / rect.height;
            let d = 22,
              hit: Arc | undefined;
            for (const a of markers ? data.rows : group) {
              const dist = Math.hypot(
                (a.x - x0) * scale - u,
                (a.y - y0) * scale - v,
              );
              if (dist < d) {
                d = dist;
                hit = a;
              }
            }
            if (hit) pick(hit);
          }}
        />
        <div className="lensTools">
          {["Full field", "Fit system", "Image detail"].map((v, i) => (
            <button key={v} aria-pressed={zoom === i} onClick={() => focus(i)}>
              {v}
            </button>
          ))}
        </div>
        <p>
          {
            [
              webb
                ? "JWST NIRCam · red F444W, green F356W, blue F277W. Same sky grid as Hubble. Colors represent infrared bands."
                : "HST · red F160W, green F814W, blue F606W. Blank channels can indicate missing coverage. Select a ring or use the image list.",
              instrument +
                " weights in the same colors. Half brightness is the sampled median positive weight in each band. Black means no support in this block.",
              modelName +
                " at " +
                (arc.z === null ? "trial " : "") +
                "z = " +
                fmt(z, 3) +
                ". Cyan indicates positive parity, amber indicates mirrored images. Brightness scales with log |μ| from 1× to 30×.",
              "Hubble on the left, Webb on the right. Cutouts and weights use Webb. Different filters and resolutions affect the appearance of each source.",
            ][mode]
          }
        </p>
      </section>
      <section>
        <div className="lensTools">
          <button aria-label="Previous source" onClick={() => other(-1)}>
            ‹
          </button>
          <select
            aria-label="Lensed source"
            value={arc.source}
            onChange={(e) => pick(groups.get(e.target.value)![0])}
          >
            {catalog.map(([key, rows]) => (
              <option key={key} value={key}>
                {key}　·　{rows.length} images　·　
                {rows[0].z === null ? "z unknown" : "z " + fmt(rows[0].z, 3)}
              </option>
            ))}
          </select>
          <button aria-label="Next source" onClick={() => other(1)}>
            ›
          </button>
          <button onClick={() => pick(groups.get("JD1")![0])}>
            JD1 · z 9.756
          </button>
        </div>
        <h2>
          Source {arc.source}{" "}
          <span>
            　{index + 1} / {groups.size}
          </span>
        </h2>
        <p>
          {data.rows.length} image positions trace {groups.size} catalog
          sources. Several sources are distinct knots in the same galaxy.
        </p>
        {unavailable ? (
          <p role="alert">
            Webb comparison unavailable. Run npm run data:lens. Hubble and CATS
            remain available.
          </p>
        ) : !otherScene ? (
          <p role="status">Checking UNCOVER data…</p>
        ) : null}
        <div className="lensStamps">
          {group.map((r, i) => (
            <button
              key={r.id}
              aria-pressed={r.id === id}
              onClick={() => pick(r)}
              style={{ color: colors[i] }}
            >
              {r.weights.some((w) => w > 0) ? (
                <Stamp scene={observation} arc={r} name={instrument} />
              ) : (
                <span className="lensGap">
                  No {webb ? "Webb" : "HST"} coverage
                </span>
              )}
              {r.id}
            </button>
          ))}
        </div>
        <p>
          Each cutout spans 9.6″. Some sources are too faint to see in these{" "}
          {instrument} filters.
        </p>
        <div className="lensReadout">
          {arc.weights.some((w) => w <= 0) && (
            <p className="lensCaution">
              No coverage at this position in{" "}
              {data.bands
                .filter((_, i) => arc.weights[i] <= 0)
                .map((b) => b.name)
                .join(", ")}
              .
            </p>
          )}
          <b>
            {id}　·　{fmt(arc.ra, 6)}°　{fmt(arc.dec, 6)}°
          </b>
          <p>
            Position QP {arc.qp} ·{" "}
            {
              [
                "",
                "compact",
                "elongated or diffuse",
                "MUSE only or very diffuse",
              ][arc.qp]
            }
            　/　{arc.region}
          </p>
          <p>
            {arc.z === null ? (
              "No spectroscopic redshift"
            ) : (
              <>
                Spectroscopic z {fmt(arc.z, 3)} · QF {arc.qf} (
                {qualities[arc.qf!]})
              </>
            )}
          </p>
          {arc.z !== null ? (
            <button
              onClick={() => trace({ name: "Abell 2744 · " + id, z: arc.z! })}
            >
              Trace light through time ↗
            </button>
          ) : (
            <label>
              Trial z {fmt(trial)}
              <input
                aria-label="Trial redshift"
                type="range"
                min=".5"
                max="12"
                step=".01"
                value={trial}
                onChange={(e) => assume(+e.target.value)}
              />
            </label>
          )}
        </div>
        <h2>Trace the light back</h2>
        <div className="lensModels" aria-label="Compare mass models">
          {[scene, otherScene].map((s, i) => {
            if (!s) return null;
            const set = s.data.rows.filter((r) => r.source === arc.source);
            const item = set.find((r) => r.id === id)!;
            const ratio = efficiency(z, s.data.model.zl);
            const spread = projectSource(set, ratio).rms;
            const d = determinant(item.kappa, item.gamma, ratio);
            return (
              <button
                key={i}
                aria-pressed={modern === !!i}
                onClick={() => useModern(!!i)}
              >
                <strong>{i ? "UNCOVER v2.0" : "CATS v4.1"}</strong>
                <span>{fmt(spread, 3)}″ RMS</span>
                <small>
                  {Math.abs(d) < 0.001 ? "≥1,000" : fmt(1 / Math.abs(d))}× ·{" "}
                  {d < 0 ? "mirrored" : "positive"}
                </small>
              </button>
            );
          })}
        </div>
        <p>
          Choose a model to update the light paths and magnification. The image
          filter stays fixed.{" "}
          {arc.z === null ? "Both use the trial redshift." : ""}
        </p>
        <p>
          Move the slider to subtract the modeled deflection. Rings stay at
          observed positions. Colored dots show the inferred source directions
          at 100%.
        </p>
        <label className="lensSlide">
          <input
            aria-label="Apply lens correction"
            type="range"
            min="0"
            max="100"
            value={fraction}
            onChange={(e) => {
              shift(+e.target.value);
              if (zoom === 2) focus(1);
            }}
          />
          <output>{fraction}%</output>
          <button
            onClick={() => {
              shift(fraction === 100 ? 0 : 100);
              focus(1);
            }}
          >
            {fraction === 100 ? "Reset" : "Apply model"}
          </button>
        </label>
        <div className="lensResidual">
          <svg
            viewBox="0 0 144 144"
            role="img"
            aria-label="Source-plane residuals"
          >
            <circle cx="72" cy="72" r="61" fill="none" stroke="#354454" />
            <path stroke="#354454" d="M11 72H133M72 11V133" />
            {model.points.map((p, i) => (
              <circle
                key={p.id}
                cx={72 + ((p.x - model.x) * 61) / maximum}
                cy={72 - ((p.y - model.y) * 61) / maximum}
                r={id === p.id ? 5 : 3.5}
                fill={colors[i]}
              >
                <title>{p.id}</title>
              </circle>
            ))}
          </svg>
          <div>
            <small>
              {modelName}　 /　 {arc.z === null ? "TRIAL z" : "SPECTROSCOPIC z"}
            </small>
            <h3>{fmt(model.rms, 3)}″ RMS spread</h3>
            <p>
              Source-plane offsets around the mean. Circle radius{" "}
              {fmt(maximum, 3)}″. North up, east left.
            </p>
            <p>
              Image {id} · |μ|{" "}
              {Math.abs(det) < 0.001 ? "≥ 1,000" : fmt(1 / Math.abs(det))}× ·{" "}
              {det < 0 ? "mirrored" : "positive parity"}
            </p>
          </div>
        </div>
        {model.rms > 1 && (
          <p className="lensCaution">
            Large disagreement. The selected mass model may poorly constrain
            this system, especially in the outskirts.
          </p>
        )}
        <details>
          <summary>Exposure, model and sources</summary>
          {data.bands.map((b, i) => (
            <p key={b.name}>
              {b.name} · {fmt(b.exposure, 0)} s mosaic exposure ·{" "}
              {arc.weights[i] > 0
                ? fmt(arc.weights[i] / b.median) + "× median weight here"
                : "no coverage here"}
            </p>
          ))}
          <p>
            The{" "}
            <a
              href="https://content.cld.iop.org/journals/0004-637X/952/1/84/revision1/apjacd643t2_mrt.txt"
              target="_blank"
              rel="noreferrer"
            >
              Bergamini et al. 2023 catalog
            </a>{" "}
            identifies 121 images with spectroscopic redshifts and 28 without.
            The final letter distinguishes repeated images. Quality refers to
            the selected image.
          </p>
          <p>
            <a
              href="https://archive.stsci.edu/pub/hlsp/frontier/abell2744/images/hst/v1.0/"
              target="_blank"
              rel="noreferrer"
            >
              Hubble Frontier Fields v1.0
            </a>{" "}
            · 60 mas grid. An asinh stretch displays flux density. Color and
            visibility depend on filter coverage and depth.
          </p>
          <p>
            <a
              href="https://archive.stsci.edu/pub/hlsp/frontier/abell2744/models/cats/v4.1/"
              target="_blank"
              rel="noreferrer"
            >
              CATS v4.1
            </a>{" "}
            predates this catalog.{" "}
            <a
              href="https://jwst-uncover.github.io/DR4.html#LensingMaps"
              target="_blank"
              rel="noreferrer"
            >
              UNCOVER v2.0
            </a>{" "}
            adds Webb spectroscopy and cluster members (Furtak et al. 2023,
            Price et al. 2025). The{" "}
            <a
              href="https://jwst-uncover.github.io/DR2.html"
              target="_blank"
              rel="noreferrer"
            >
              NIRCam DR2 mosaics
            </a>{" "}
            are resampled onto the Hubble grid. Coverage does not establish a
            detection. The models have different origins and constraints.
            Smaller spread alone cannot establish which model is more accurate.
            Lens z = {data.model.zl}. The flat model uses H₀ = 70 km/s/Mpc and
            Ωₘ = 0.3. Deflections scale by Dₗₛ / Dₛ = {fmt(q, 5)}. The paths
            interpolate angular corrections, not physical light trajectories.
            RMS measures disagreement between projected positions. Magnification
            near critical curves is highly uncertain. The timeline uses its own
            background cosmology.
          </p>
        </details>
      </section>
    </div>
  );
}
