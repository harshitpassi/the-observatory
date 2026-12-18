import { read } from "../field/resource";
import { direction, MPC, type Mark } from "./space";
import { distanceAt } from "./quasars";
import release from "../../reports/des-space.json";

export type DesLayer = {
  bin: number;
  records: DataView;
  coords: Float64Array;
  count: number;
};
// Linear interpolation on a 0.0001 grid avoids millions of redundant distance integrals.
const table = Float64Array.from(
  { length: 9002 },
  (_, i) => distanceAt(i / 10000).mpc,
);
export function desDistance(z: number) {
  const u = z * 10000,
    i = Math.floor(u);
  return table[i] + (table[i + 1] - table[i]) * (u - i);
}
export function unpack(bytes: Uint8Array, bin: number): DesLayer {
  const records = new DataView(
    bytes.buffer,
    bytes.byteOffset,
    bytes.byteLength,
  );
  const count = bytes.byteLength / 32;
  if (!Number.isInteger(count)) throw Error("Invalid DES record length");
  const coords = new Float64Array(count * 3);
  for (let i = 0; i < count; i++) {
    const k = i * 32;
    const ra = records.getFloat64(k, true),
      dec = records.getFloat64(k + 8, true),
      z = records.getFloat32(k + 16, true);
    direction(ra, dec)
      .multiplyScalar(desDistance(z) * MPC)
      .toArray(coords, i * 3);
  }
  return { bin, records, coords, count };
}
async function decode(key: string, signal: AbortSignal) {
  const encoded = JSON.parse(
    new TextDecoder().decode(await read(key, "json", signal)),
  );
  const raw = atob(encoded);

  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return bytes;
}
export async function loadDes(bin: number, signal: AbortSignal) {
  const { key, count } = bin < 0 ? release.preview : release.bands[bin];
  const bytes = await decode(key, signal);
  if (bytes.length !== count * 32) throw Error("DES slice mismatch");
  return unpack(bytes, bin);
}
export async function findDes(id: number, signal: AbortSignal) {
  const part = release.index.find((p) => p.lo <= id && id <= p.hi);
  if (!part) return;
  const bytes = await decode(part.key, signal);
  if (bytes.length !== 5 * part.count) throw Error("DES index mismatch");
  const view = new DataView(bytes.buffer);
  let lo = 0,
    hi = part.count;
  while (lo < hi) {
    const mid = (lo + hi) >>> 1;
    if (view.getUint32(mid * 5, true) < id) lo = mid + 1;
    else hi = mid;
  }
  if (lo === part.count || view.getUint32(lo * 5, true) !== id) return;
  const bin = view.getUint8(lo * 5 + 4);
  const data = await loadDes(bin, signal);
  for (let i = 0; i < data.count; i++) {
    if (data.records.getUint32(i * 32 + 24, true) === id)
      return { data, mark: markAt(data, i) };
  }
  throw Error("Missing DES object");
}
export function desMark(
  id: number,
  ra: number,
  dec: number,
  z: number,
  error: number,
): Mark {
  const d = distanceAt(z);
  return {
    name: "DES " + id,
    pos: direction(ra, dec).multiplyScalar(d.mpc * MPC),
    redshift: z,
    span: Math.max(200, d.mpc * 0.32) * MPC,
    kind: "Galaxy · DES Y3 redMaGiC",
    url: "https://des.ncsa.illinois.edu/releases/y3a2/Y3redmagic",
    desError: error,
    note:
      "Photometric z " +
      z.toFixed(5) +
      " ± " +
      error.toFixed(5) +
      " · " +
      d.mpc.toFixed(1) +
      " Mpc comoving · RA " +
      ra.toFixed(4) +
      "°, Dec " +
      dec.toFixed(4) +
      "°. The radial line spans the catalog’s redshift estimate ± one reported error.",
  };
}
export function markAt(layer: DesLayer, i: number) {
  const r = layer.records,
    k = i * 32;
  return desMark(
    r.getUint32(k + 24, true),
    r.getFloat64(k, true),
    r.getFloat64(k + 8, true),
    r.getFloat32(k + 16, true),
    r.getFloat32(k + 20, true),
  );
}
