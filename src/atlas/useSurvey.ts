import { useState, useEffect, useMemo } from "react";
import { readTiles, visible, type Index, position } from "./octree";
import type { Camera } from "./draw";
import type { Row, Catalog } from "./space";

const cache = new Map<string, Row[]>();
async function read(file: string, signal: AbortSignal) {
  const saved = cache.get(file);
  if (saved) return saved;
  const response = await fetch("/cache/spatial/" + file + ".json", { signal });
  if (!response.ok) throw Error("Missing region");
  const rows: Row[] = await response.json();
  const bytes = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(JSON.stringify(rows)),
  );
  const digest = Array.from(new Uint8Array(bytes), (b) =>
    b.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== file) throw Error("Checksum mismatch");
  signal.throwIfAborted();
  if (cache.size >= 256) cache.delete(cache.keys().next().value!);
  cache.set(file, rows);
  return rows;
}
export function useSurvey(
  catalog: (Catalog & { index?: Index }) | null,
  cam: Camera,
) {
  const [aspect, resize] = useState(innerWidth / innerHeight);
  const [result, set] = useState<{ key: string; rows?: Row[] }>({ key: "" });
  useEffect(() => {
    const changed = () => resize(innerWidth / innerHeight);
    window.addEventListener("resize", changed);
    return () => window.removeEventListener("resize", changed);
  }, []);
  const index = catalog?.index;
  const nodes =
    index && 10 ** cam.log > 7e6 ? visible(index.root, cam, aspect) : [];
  const key =
    index && 10 ** cam.log > 7e6
      ? index.hash + nodes.map((n) => n.file).join("")
      : "";
  useEffect(() => {
    if (!key) return;
    const controller = new AbortController();
    const timer = setTimeout(() => {
      readTiles(nodes, controller.signal, read)
        .then((rows) => {
          if (!controller.signal.aborted) set({ key, rows });
        })
        .catch(() => {
          if (!controller.signal.aborted) set({ key });
        });
    }, 100);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [key]);
  const resolved = !!key && result.key === key;
  const rows = resolved && result.rows ? result.rows : catalog?.galaxies.data;
  const galaxies = useMemo(
    () => rows?.map((r) => ({ p: position(r), m: r[4] })) ?? [],
    [rows],
  );
  const data =
    catalog && rows
      ? { ...catalog, galaxies: { ...catalog.galaxies, data: rows } }
      : null;
  const status = !index
    ? "Original catalog"
    : resolved && result.rows
      ? nodes.length +
        " tiles · " +
        result.rows.length.toLocaleString() +
        " source rows loaded"
      : resolved
        ? "Tile unavailable · sampled preview"
        : "Sampled preview · " +
          index.preview.length.toLocaleString() +
          " of " +
          index.root.count.toLocaleString();
  return { data, galaxies, status };
}
