import { direction, gal, type Catalog } from "../atlas/space";
import { loadDes, type DesLayer } from "../atlas/desSpace";
import type { positions } from "../atlas/quasars";
import { read } from "../field/resource";
import { read as readMap } from "./planck";
import { epoch, surveyRadius, today, cmb } from "./cosmology";
import { pixel } from "./healpix";
import atlas from "../../reports/atlas.json";
import hudf from "../../reports/hudf.json";
import jades from "../../reports/jades.json";
import matched from "../../reports/matched.json";
import type { Target } from "../field/Jades";

export const layers = [
  {
    name: "2MRS",
    color: "#ffe0a1",
    note: "Barycentric cz ≥ 1,000 km/s. Nearby velocities can bias inferred distances.",
    url: atlas.galaxies.url,
  },
  {
    name: "2dFGRS",
    color: "#93bfff",
    note: "Spectroscopic z 0.08–0.30, quality ≥ 3. Two narrow survey strips.",
    url: atlas.deep.url,
  },
  {
    name: "DES Y3",
    color: "#55e8c2",
    note: "Photometric z 0.15–0.90. Positive weights only. The sample brightens at 0.65.",
    url: "https://des.ncsa.illinois.edu/releases/y3a2/Y3redmagic",
  },
  {
    name: "SDSS DR16Q",
    color: "#c6a6ff",
    note: "Quasars at catalog z 3–7. The angular pattern includes survey boundaries.",
    url: "https://cdsarc.cds.unistra.fr/viz-bin/cat/VII/289",
  },
  {
    name: "MUSE DR2",
    color: "#ffa175",
    note: "Positive catalog redshifts in the Hubble Ultra Deep Field. Confidence varies.",
    url: "https://amused.univ-lyon1.fr/project/UDF/",
  },
  {
    name: "JADES DR4",
    color: "#fff3a1",
    note: "NIRSpec grades A–C in the XDF footprint. Repeated observations are retained.",
    url: "https://archive.stsci.edu/hlsp/jades",
  },
];
export type Record3D = {
  id: string;
  ra: number;
  dec: number;
  z: number;
  quality?: string;
};
export type Cloud = {
  layer: number;
  xyz: Float32Array;
  count: number;
  record: (i: number) => Record3D;
};
export const radiusFor = (z: number) =>
  z <= 7 ? surveyRadius(z) : epoch(z).comoving;
const rad = Math.PI / 180;
export function cloud(
  layer: number,
  count: number,
  record: Cloud["record"],
): Cloud {
  const xyz = new Float32Array(3 * count);
  for (let i = 0; i < count; i++) {
    const { ra, dec, z } = record(i);
    if (!Number.isFinite(ra + dec + z) || Math.abs(dec) > 90 || z <= 0)
      throw Error("Invalid survey coordinates");
    const r = radiusFor(z),
      p = r * Math.cos(dec * rad);
    xyz[i * 3] = p * Math.cos(ra * rad);
    xyz[i * 3 + 1] = p * Math.sin(ra * rad);
    xyz[i * 3 + 2] = r * Math.sin(dec * rad);
  }
  return { layer, xyz, count, record };
}
export function desCloud(slice: DesLayer): Cloud {
  // Keep compact positions and the original row bytes. Discard the atlas cosmology coordinates.
  const r = slice.records;
  return cloud(2, slice.count, (i) => ({
    id: String(r.getUint32(32 * i + 24, true)),
    ra: r.getFloat64(32 * i, true),
    dec: r.getFloat64(32 * i + 8, true),
    z: r.getFloat32(32 * i + 16, true),
    quality: "Photo-z error ± " + r.getFloat32(32 * i + 20, true).toFixed(5),
  }));
}
export const desShell = async (bin: number, signal: AbortSignal) =>
  desCloud(await loadDes(bin, signal));
export function quasarCloud(rows: ReturnType<typeof positions>) {
  return cloud(3, rows.length, (i) => rows[i]);
}
export async function localClouds(signal: AbortSignal) {
  const response = await fetch("/cache/atlas.json", { signal });
  if (!response.ok) throw Error("Missing catalog");
  const data: Catalog = await response.json();
  return Promise.all(
    (["galaxies", "deep"] as const).map(async (key, layer) => {
      const rows = data[key].data;
      const digest = await crypto.subtle.digest(
        "SHA-256",
        new TextEncoder().encode(JSON.stringify(rows)),
      );
      if (
        Array.from(new Uint8Array(digest), (x) =>
          x.toString(16).padStart(2, "0"),
        ).join("") !== atlas[key].rowsSha256
      )
        throw Error("Catalog checksum");
      return cloud(layer, rows.length, (i) => {
        const [id, ra, dec, v, flag] = rows[i];
        return {
          id,
          ra,
          dec,
          z: layer === 0 ? v / 299792.458 : v,
          quality: layer === 0 ? "cz " + v + " km/s" : "Quality " + flag,
        };
      });
    }),
  );
}
export async function narrowCloud(layer: 4 | 5, signal: AbortSignal) {
  const value = JSON.parse(
    new TextDecoder().decode(
      await read((layer === 4 ? hudf : jades).catalog, "json", signal),
    ),
  );
  if (layer === 4) {
    const rows = (value.rows as (Record3D & { conf: number })[]).filter(
      (r) => r.z > 0,
    );
    return cloud(layer, rows.length, (i) => ({
      ...rows[i],
      id: String(rows[i].id),
      quality: "Confidence " + rows[i].conf,
    }));
  }
  const rows = (value as Target[]).filter(
    (r) => r.z !== null && r.z > 0 && ["A", "B", "C"].includes(r.flag),
  );
  return cloud(layer, rows.length, (i) => {
    const r = rows[i];
    return {
      id: r.key,
      ra: r.ra,
      dec: r.dec,
      z: r.z!,
      quality: "NIRSpec " + r.flag,
    };
  });
}
export function skyData(mission: "planck" | "wmap", signal: AbortSignal) {
  return readMap(matched.maps[mission], matched.stats.total, signal);
}
export const surface = cmb.comoving / today.distance;
// Axes in ICRS. Depth points toward the viewer. The far half of the sphere is visible.
export function basis(yaw: number, pitch: number) {
  const right = direction(yaw + 90, 0),
    up = direction(yaw, pitch + 90),
    front = direction(yaw, pitch);
  return { right, up, front };
}
const gx = gal(0, 0),
  gy = gal(90, 0),
  gz = gal(0, 90);
export function skyLookup(v: ReturnType<typeof direction>) {
  const l = Math.atan2(gy.dot(v), gx.dot(v)) / rad,
    b = Math.asin(Math.max(-1, Math.min(1, gz.dot(v)))) / rad;
  return { index: pixel(l, b, 9) >> 4, l: (l + 360) % 360, b };
}
export function backRay(x: number, y: number, axes: ReturnType<typeof basis>) {
  const r = x * x + y * y;
  return r > 1
    ? null
    : axes.right
        .clone()
        .multiplyScalar(x)
        .addScaledVector(axes.up, y)
        .addScaledVector(axes.front, -Math.sqrt(1 - r));
}
