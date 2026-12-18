import { gal, direction } from "./space";
import { patchAt } from "../sky/healpix";
import { read } from "../sky/planck";
import type { SZ, Xray } from "./clusters";
export const fieldSize = 361;
export function skyCoords(r: SZ | Xray) {
  const v = direction(r.ra, r.dec);
  const x = gal(0, 0).dot(v),
    y = gal(90, 0).dot(v),
    z = gal(0, 90).dot(v);
  return {
    lon: ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360,
    lat: (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI,
  };
}
export function projectCenter(
  c: ReturnType<typeof skyCoords>,
  r: SZ | Xray,
  span: number,
) {
  const v = direction(r.ra, r.dec),
    along = v.dot(gal(c.lon, c.lat));
  const dx = v.dot(gal(c.lon + 90, 0)),
    dy = v.dot(gal(c.lon, c.lat + 90));
  const scale = 2 * along * Math.tan((span * Math.PI) / 360);
  return [0.5 - dx / scale, 0.5 - dy / scale];
}
export function fieldGrid(center: ReturnType<typeof skyCoords>, span: number) {
  const indices = new Uint32Array(fieldSize * fieldSize);
  const ids = new Set<number>();
  for (let i = 0; i < indices.length; i++) {
    const { index } = patchAt(
      center.lon,
      center.lat,
      ((i % fieldSize) + 0.5) / fieldSize,
      (Math.floor(i / fieldSize) + 0.5) / fieldSize,
      span / 2,
    );
    indices[i] = index;
    ids.add(index >> 18);
  }
  return { indices, ids };
}
export async function sampleGrid(
  grid: ReturnType<typeof fieldGrid>,
  keys: string[],
  signal: AbortSignal,
) {
  const loaded = new Map<number, Float32Array>();
  const length = 262144;
  await Promise.all(
    [...grid.ids].map(async (tile) =>
      loaded.set(tile, await read(keys[tile], length * 2, signal)),
    ),
  );
  return [0, 1].map((k) =>
    Float32Array.from(
      grid.indices,
      (index) => loaded.get(index >> 18)![k * length + (index % length)],
    ),
  );
}
