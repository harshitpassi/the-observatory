import { useState, useEffect } from "react";
import { frame, rank, type Frame } from "../catalog";
import bodies from "../../data/curated/solar.json";
export const targetNames = new Map(bodies.map((x) => [x.id, x.name]));
type Props = { onClose: () => void; initialTarget?: string };
export function Collection({ onClose, initialTarget }: Props) {
  const [rows, load] = useState<Frame[]>([]),
    [sort, order] = useState("Latest observed"),
    [target, select] = useState(initialTarget ?? "All"),
    [chosen, pick] = useState(""),
    [pair, compare] = useState(initialTarget === "899"),
    [second, setSecond] = useState(""),
    [caption, show] = useState(true),
    [copy, copied] = useState(false),
    [start, from] = useState(""),
    [end, to] = useState("");
  const [transform, move] = useState({ x: 0, y: 0, k: 1 });
  const [filters, filter] = useState<Record<string, string>>({});
  const fields = {
    Mission: (x: Frame) => x.mission,
    Instrument: (x: Frame) => x.instrument,
    Wavelength: (x: Frame) => x.filters.join(", ") || "Unknown",
    Treatment: (x: Frame) => x.treatment.join(", "),
  };
  useEffect(() => {
    fetch("/cache/frames.json")
      .then((r) => r.json())
      .then((x) => load(frame.array().parse(x)))
      .catch(() => load([]));
    const key = (e: KeyboardEvent) => {
      if (e.key === " " && !(e.target instanceof HTMLButtonElement)) {
        e.preventDefault();
        show((x) => !x);
      }
    };
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  }, []);
  const matches = rank(rows, sort === "Recently published").filter(
    (x) =>
      (target === "All" || String(x.targetNaifId) === target) &&
      (!start || (!!x.capture && x.capture.end >= start)) &&
      (!end || (!!x.capture && x.capture.start <= end)) &&
      Object.entries(fields).every(
        ([k, get]) => !filters[k] || get(x) === filters[k],
      ),
  );
  if (sort === "Curator’s picks")
    matches.sort(
      (a, b) => Number(b.id === "PIA21392") - Number(a.id === "PIA21392"),
    );
  const item = matches.find((x) => x.id === chosen) || matches[0];
  const other =
    matches.find((x) => x !== item && x.id === second) ??
    matches.find((x) => x !== item);
  const reset = () => {
    move({ x: 0, y: 0, k: 1 });
    copied(false);
  };
  return (
    <div className="collection">
      <nav>
        <button onClick={onClose}>
          ← {initialTarget ? "Atlas" : "Journey"}
        </button>
        <strong>Observations</strong>
        <select
          aria-label="Order"
          onChange={(e) => {
            order(e.target.value);
            pick("");
            reset();
          }}
        >
          {["Latest observed", "Recently published", "Curator’s picks"].map(
            (x) => (
              <option key={x}>{x}</option>
            ),
          )}
        </select>
        <select
          aria-label="Target"
          value={target}
          onChange={(e) => {
            select(e.target.value);
            reset();
          }}
        >
          <option value="All">All targets</option>
          {[...new Set(rows.map((m) => m.targetNaifId))]
            .sort((a, b) => a - b)
            .map((id) => (
              <option key={id} value={id}>
                {targetNames.get(id) ?? id}
              </option>
            ))}
        </select>
        {Object.entries(fields).map(([k, get]) => (
          <select
            aria-label={k}
            key={k}
            onChange={(e) => filter({ ...filters, [k]: e.target.value })}
          >
            <option value="">{k}</option>
            {[...new Set(rows.map(get))].map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
        <input
          type="date"
          aria-label="Capture start"
          value={start}
          onChange={(e) => from(e.target.value)}
        />
        <input
          type="date"
          aria-label="Capture end"
          value={end}
          onChange={(e) => to(e.target.value)}
        />
      </nav>
      <nav>
        {matches.map((m) => (
          <button
            key={m.id}
            className={m === item ? "active" : ""}
            onClick={() => {
              pick(m.id);
              reset();
            }}
          >
            {targetNames.get(m.targetNaifId) ?? m.targetNaifId} · {m.id}
          </button>
        ))}
        {other && (
          <button
            onClick={() => {
              compare(!pair);
              reset();
            }}
          >
            {pair ? "Single" : "Compare side by side"}
          </button>
        )}
        {pair && other && (
          <select
            aria-label="Second observation"
            value={other.id}
            onChange={(e) => {
              setSecond(e.target.value);
              reset();
            }}
          >
            {matches
              .filter((m) => m !== item)
              .map((m) => (
                <option key={m.id} value={m.id}>
                  {targetNames.get(m.targetNaifId)} · {m.id}
                </option>
              ))}
          </select>
        )}
        <button onClick={reset}>Fit</button>
        <button onClick={() => show(!caption)}>Caption</button>
      </nav>
      {!item ? (
        <p>
          No matching cached frames. Check the filters or run npm run data:sync.
        </p>
      ) : (
        <div className="panes">
          {(pair && other ? [item, other] : [item]).map((m) => (
            <div className="pane" key={m.id}>
              <div
                className="viewport"
                onPointerDown={(e) =>
                  e.currentTarget.setPointerCapture(e.pointerId)
                }
                onPointerMove={(e) => {
                  if (e.buttons === 1)
                    move((a) => ({
                      ...a,
                      x: a.x + e.movementX,
                      y: a.y + e.movementY,
                    }));
                }}
                onDoubleClick={(e) => {
                  const el = e.currentTarget;
                  move({
                    x: 0,
                    y: 0,
                    k:
                      1 /
                      (devicePixelRatio *
                        Math.min(
                          el.clientWidth / m.dimensionsPx[0],
                          el.clientHeight / m.dimensionsPx[1],
                        )),
                  });
                }}
                onWheel={(e) => {
                  if (!e.metaKey && !e.ctrlKey)
                    move((a) => ({
                      ...a,
                      k: Math.min(
                        40,
                        Math.max(0.5, a.k * Math.exp(-e.deltaY * 0.001)),
                      ),
                    }));
                }}
              >
                <img
                  alt={m.id + " · " + m.instrument}
                  draggable={false}
                  src={"/cache/" + m.sha256 + ".jpg"}
                  style={{
                    transform:
                      "translate(" +
                      transform.x +
                      "px," +
                      transform.y +
                      "px) scale(" +
                      transform.k +
                      ")",
                  }}
                />
              </div>
              {caption && (
                <div className="meta">
                  <strong>
                    {m.mission} · {m.instrument} · {m.kind} ·{" "}
                    {m.treatment.join(", ")}
                  </strong>{" "}
                  {m.filters.length > 0 && " · " + m.filters.join(", ")} ·
                  Captured {m.capture?.end ?? "unknown"} · Published{" "}
                  {m.published ?? "unknown"} · {m.dimensionsPx.join(" × ")} px
                  <br />
                  {m.credit}
                  <br />
                  <a href={m.publisherPage} target="_blank" rel="noreferrer">
                    Publisher ↗
                  </a>{" "}
                  ·{" "}
                  <a
                    href={"/cache/" + m.sha256 + ".jpg"}
                    download={m.id + ".jpg"}
                  >
                    Original
                  </a>{" "}
                  <button
                    onClick={async () => {
                      await navigator.clipboard.writeText(m.credit);
                      copied(true);
                    }}
                  >
                    {copy ? "Copied" : "Copy credit"}
                  </button>{" "}
                  · Double-click 1:1 ·{" "}
                  {m.id === "PIA14934"
                    ? "≈50 km/px at Saturn"
                    : m.id === "PIA25334"
                      ? "≈1 km/px at Europa"
                      : "Scale unknown"}
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
