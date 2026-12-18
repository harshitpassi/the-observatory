import { Vector3 } from "three";
import { comoving, direction, type Row } from "./space";
import type { Camera } from "./draw";
export type Tile = {
  center: number[];
  half: number;
  count: number;
  children?: Tile[];
  file?: string;
};
export type Index = {
  version: 1;
  root: Tile;
  preview: Row[];
  selection: string;
  credit: string;
  hash: string;
};
export function position(row: Row) {
  return direction(row[1], row[2]).multiplyScalar(
    comoving(row[3] / 299792.458),
  );
}
export function partition(
  rows: Row[],
  write: (rows: Row[]) => string,
  limit = 1024,
): Tile {
  if (!rows.length || limit < 1) throw Error("Empty or invalid partition");
  const pts = rows.map((row) => ({ row, p: position(row) }));
  let radius = 1;
  for (const { p } of pts) {
    if (!Number.isFinite(p.length())) throw Error("Invalid coordinates");
    radius = Math.max(radius, Math.abs(p.x), Math.abs(p.y), Math.abs(p.z));
  }
  function split(
    items: typeof pts,
    center: Vector3,
    half: number,
    depth: number,
  ): Tile {
    const node: Tile = { center: center.toArray(), half, count: items.length };
    if (items.length <= limit || depth >= 24)
      return { ...node, file: write(items.map((x) => x.row)) };
    const bins = Array.from({ length: 8 }, () => [] as typeof pts);
    for (const item of items) {
      const p = item.p;
      bins[
        +(p.x >= center.x) + 2 * +(p.y >= center.y) + 4 * +(p.z >= center.z)
      ].push(item);
    }
    node.children = bins.flatMap((bin, k) =>
      bin.length
        ? [
            split(
              bin,
              center
                .clone()
                .addScaledVector(
                  new Vector3(k & 1 ? 1 : -1, k & 2 ? 1 : -1, k & 4 ? 1 : -1),
                  half / 2,
                ),
              half / 2,
              depth + 1,
            ),
          ]
        : [],
    );
    return node;
  }
  return split(pts, new Vector3(), radius, 0);
}
export function visible(root: Tile, cam: Camera, aspect: number) {
  const { yaw, tilt, center, slab } = cam,
    span = 10 ** cam.log;
  const right = new Vector3(Math.cos(yaw), Math.sin(yaw), 0);
  const up = new Vector3(
    -Math.sin(yaw) * Math.sin(tilt),
    Math.cos(yaw) * Math.sin(tilt),
    Math.cos(tilt),
  );
  const normal = right.clone().cross(up);
  const out: Tile[] = [];
  function visit(t: Tile) {
    const offset = new Vector3(...t.center).sub(center);
    const outside = (axis: Vector3, extent: number) =>
      Math.abs(offset.dot(axis)) >
      extent +
        t.half * (Math.abs(axis.x) + Math.abs(axis.y) + Math.abs(axis.z));
    if (
      outside(right, 0.51 * span) ||
      outside(up, (0.54 * span) / aspect) ||
      outside(normal, (slab * span) / 2)
    )
      return;
    if (t.children) t.children.forEach(visit);
    else out.push(t);
  }
  visit(root);
  return out;
}
export async function readTiles(
  nodes: Tile[],
  signal: AbortSignal,
  read: (file: string, signal: AbortSignal) => Promise<Row[]>,
) {
  let cursor = 0;
  const batches: Row[][] = [];
  await Promise.all(
    Array.from({ length: Math.min(6, nodes.length) }, async () => {
      while (cursor < nodes.length) {
        signal.throwIfAborted();
        const i = cursor++,
          node = nodes[i];
        if (!node.file || !/^[a-f0-9]{64}$/.test(node.file))
          throw Error("Invalid tile key");
        const rows = await read(node.file, signal);
        signal.throwIfAborted();
        if (rows.length !== node.count) throw Error("Incomplete tile");
        batches[i] = rows;
      }
    }),
  );
  signal.throwIfAborted();
  return batches.flat();
}
