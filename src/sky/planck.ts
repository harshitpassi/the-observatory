import planck from "../../reports/planck.json";
import wmap from "../../reports/wmap.json";
import { patchAt } from "./healpix";
export type Layer = keyof typeof planck.layers | "WMAP";
export type Center = { lon: number; lat: number };
export async function read(hash: string, length: number, signal: AbortSignal) {
  const url =
    hash === wmap.derivedSha256
      ? "/cache/wmap.bin"
      : "/cache/planck/" + hash + ".bin";
  const r = await fetch(url, { signal });
  if (!r.ok) throw Error("Missing map");
  const bytes = await r.arrayBuffer();
  if (bytes.byteLength !== 4 * length) throw Error("Wrong size");
  const actual = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (actual !== hash) throw Error("Damaged map");
  return new Float32Array(bytes);
}
export const size = 501;
export async function loadMap(
  layer: Layer,
  signal: AbortSignal,
  center?: Center,
) {
  if (layer === "WMAP") return read(wmap.derivedSha256, wmap.pixels, signal);
  const info = planck.layers[layer];
  if (!center) return read(info.overview, wmap.pixels, signal);
  const indices = new Int32Array(size * size),
    tiles = new Map<number, Float32Array>();
  for (let k = 0; k < indices.length; k++) {
    const { index } = patchAt(
      center.lon,
      center.lat,
      ((k % size) + 0.5) / size,
      (Math.floor(k / size) + 0.5) / size,
    );
    indices[k] = index;
    if (!tiles.has(index >> 18)) tiles.set(index >> 18, new Float32Array(0));
  }
  await Promise.all(
    [...tiles.keys()].map(async (id) =>
      tiles.set(id, await read(info.tiles[id], 1 << 18, signal)),
    ),
  );
  return Float32Array.from(indices, (i) => tiles.get(i >> 18)![i & 262143]);
}
