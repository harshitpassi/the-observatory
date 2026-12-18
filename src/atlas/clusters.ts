import release from "../../reports/clusters.json";
import { MPC, direction, type Mark } from "./space";
import { distanceAt } from "./quasars";
export type Xray = {
  id: string;
  name: string;
  other: string;
  ra: number;
  dec: number;
  z: number;
  mass: number;
  radius: number;
  lum: number;
  cat: string;
  notes: string;
};
export type SZ = {
  id: string;
  ra: number;
  dec: number;
  mcxc: string;
  z: number | null;
  mass: number | null;
  lower: number | null;
  upper: number | null;
  y: number;
  error: number;
  snr: number;
  posError: number;
  infrared: number;
  val: number;
  zID: string;
  notes: string;
};
export type Catalogs = { x: Xray[]; p: SZ[] };
export type Association = { id: string; x?: Xray; p?: SZ; aliases: string };
export const xSource = "https://doi.org/10.26093/cds/vizier.35340109";
export const pSource = "https://arxiv.org/abs/1502.01598";
export function associate({ x, p }: Catalogs) {
  const lookup = new Map(x.map((r) => [r.id, r]));
  const used = new Set<string>();
  const rows: Association[] = [];
  function add(x?: Xray, p?: SZ) {
    rows.push({
      id: p?.id ?? "MCXC " + x!.id,
      x,
      p,
      aliases: [x?.id, x?.name, x?.other, p?.id, p?.zID]
        .join(" ")
        .toLowerCase(),
    });
  }
  for (const r of p) {
    const other = lookup.get(r.mcxc);
    if (other) used.add(other.id);
    add(other, r);
  }
  for (const r of x) if (!used.has(r.id)) add(r);
  return rows;
}
export function clusterMark(r: Xray | SZ): Mark | null {
  if (!r.z) return null;
  const x = "lum" in r;
  const d = distanceAt(r.z);
  return {
    name: x ? "MCXC " + r.id : r.id,
    kind: x ? "X-ray cluster · MCXC" : "Microwave detection · PSZ2",
    pos: direction(r.ra, r.dec).multiplyScalar(d.mpc * MPC),
    redshift: r.z,
    span: Math.max(65, Math.min(450, d.mpc * 0.38)) * MPC,
    url: x ? xSource : pSource,
    cluster: true,
    note:
      (x
        ? (r.name || r.other) + " · X-ray M₅₀₀ " + r.mass.toFixed(2)
        : "Planck SZ mass proxy " + r.mass!.toFixed(2)) +
      " × 10¹⁴ M☉ · z " +
      r.z +
      " · " +
      d.mpc.toFixed(1) +
      " Mpc comoving. Position inferred from redshift.",
  };
}
export function separation(x: Xray, p: SZ) {
  return (
    (direction(x.ra, x.dec).angleTo(direction(p.ra, p.dec)) * 10800) / Math.PI
  );
}
export async function loadClusters(signal: AbortSignal) {
  const res = await fetch("/cache/" + release.sha256 + ".json", { signal });
  if (!res.ok) throw Error("Missing cluster data");
  const buf = await res.arrayBuffer();
  if (
    Array.from(
      new Uint8Array(await crypto.subtle.digest("SHA-256", buf)),
      (v) => v.toString(16).padStart(2, "0"),
    ).join("") !== release.sha256
  )
    throw Error("Cluster checksum");
  return JSON.parse(new TextDecoder().decode(buf)) as Catalogs;
}

// A display threshold in redshift, not a membership or validation criterion.
export function differentDepths(row: Association) {
  return (
    !!row.x &&
    row.p?.z != null &&
    Math.round(Math.abs(row.x.z - row.p.z) * 1e6) > 10000
  );
}

export function neighborhood(catalog: Catalogs, anchor: Xray | SZ) {
  if (!anchor.z) return [];
  const radial = direction(anchor.ra, anchor.dec),
    east = direction(anchor.ra + 90, 0),
    north = direction(anchor.ra, anchor.dec + 90);
  const origin = radial.clone().multiplyScalar(distanceAt(anchor.z).mpc);
  return [...catalog.x, ...catalog.p]
    .flatMap((entry) => {
      if (!entry.z) return [];
      const offset = direction(entry.ra, entry.dec)
        .multiplyScalar(distanceAt(entry.z).mpc)
        .sub(origin);
      return [
        {
          entry,
          along: offset.dot(radial),
          east: offset.dot(east),
          north: offset.dot(north),
          distance: offset.length(),
        },
      ];
    })
    .sort((a, b) => a.distance - b.distance);
}
