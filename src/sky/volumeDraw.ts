import { direction, gal } from "../atlas/space";
import {
  basis,
  type Cloud,
  layers,
  radiusFor,
  type Record3D,
} from "./volumeData";
import { cmb, hubbleMpc, today } from "./cosmology";
import { pixel } from "./healpix";
export type View = {
  yaw: number;
  pitch: number;
  radius: number;
  offset: number;
  half: number;
  show: boolean[];
  rings: boolean;
};
export type Selection = Record3D & { layer: number };
export const dimension = 1040,
  mid = dimension / 2,
  extent = 464;
const galAxes = [gal(0, 0), gal(90, 0), gal(0, 90)];
const rgb = layers.map((l) =>
  l.color
    .slice(1)
    .match(/../g)!
    .map((x) => parseInt(x, 16)),
);
export const home: View = {
  yaw: -35,
  pitch: 23,
  radius: today.distance,
  offset: 0,
  half: 1,
  show: layers.map(() => true),
  rings: true,
};
export function project(v: View, sel: Record3D) {
  const b = basis(v.yaw, v.pitch),
    p = direction(sel.ra, sel.dec).multiplyScalar(radiusFor(sel.z) / v.radius);
  return {
    x: mid + p.dot(b.right) * extent,
    y: mid - p.dot(b.up) * extent,
    depth: p.dot(b.front),
    inside:
      p.length() <= 1.0000001 && Math.abs(p.dot(b.front) - v.offset) <= v.half,
  };
}
export function skyCanvas(
  map: Float32Array,
  yaw: number,
  pitch: number,
  size = 512,
) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const ctx = c.getContext("2d")!,
    image = ctx.createImageData(size, size),
    { right, up, front } = basis(yaw, pitch);
  const [a, b, d] = galAxes.map((v) => [v.dot(right), v.dot(up), v.dot(front)]);
  const factor = Math.PI / 180;
  for (let j = 0; j < size; j++) {
    const y = 1 - ((j + 0.5) * 2) / size;
    for (let i = 0; i < size; i++) {
      const x = ((i + 0.5) * 2) / size - 1,
        r = x * x + y * y;
      if (r > 1) continue;
      const z = -Math.sqrt(1 - r);
      const lon =
        Math.atan2(
          b[0] * x + b[1] * y + b[2] * z,
          a[0] * x + a[1] * y + a[2] * z,
        ) / factor;
      const lat =
        Math.asin(Math.max(-1, Math.min(1, d[0] * x + d[1] * y + d[2] * z))) /
        factor;
      const t = map[pixel(lon, lat, 9) >> 4],
        k = 4 * (j * size + i);
      const heat = Math.min(1, Math.abs(t) / 125);
      const limb = 0.38 + 0.62 * r * r;
      const color = !Number.isFinite(t)
        ? [10, 16, 24]
        : t >= 0
          ? [43 + 146 * heat, 46 + 41 * heat, 63 - 38 * heat]
          : [43 - 32 * heat, 46 + 68 * heat, 63 + 132 * heat];
      for (let h = 0; h < 3; h++) image.data[k + h] = color[h] * limb;
      image.data[k + 3] = 255;
    }
  }
  ctx.putImageData(image, 0, 0);
  return c;
}
export function paint(
  ctx: CanvasRenderingContext2D,
  clouds: Cloud[],
  v: View,
  sky: HTMLCanvasElement | undefined,
  selected?: Selection,
) {
  const b = basis(v.yaw, v.pitch),
    scale = extent / v.radius;
  ctx.fillStyle = "#050910";
  ctx.fillRect(0, 0, dimension, dimension);
  const ring = (r: number, color: string, dash: number[] = []) => {
    ctx.beginPath();
    ctx.arc(mid, mid, r, 0, 2 * Math.PI);
    ctx.strokeStyle = color;
    ctx.lineWidth = 1.5;
    ctx.setLineDash(dash);
    ctx.stroke();
    ctx.setLineDash([]);
  };
  const horizon = v.radius >= today.distance - 1e-6;
  const whole = v.radius >= cmb.comoving;
  const at = cmb.comoving * scale;
  if (sky && whole) ctx.drawImage(sky, mid - at, mid - at, at * 2, at * 2);
  else {
    const grad = ctx.createRadialGradient(mid, mid, 0, mid, mid, extent);
    grad.addColorStop(0, "#0b1522");
    grad.addColorStop(0.9, "#0a111c");
    grad.addColorStop(1, "#13212c");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(mid, mid, extent, 0, 2 * Math.PI);
    ctx.fill();
  }
  if (v.rings) {
    ctx.lineWidth = 1;
    ctx.strokeStyle = "#9abada34";
    for (let l = 0; l < 180; l += 30) {
      ctx.beginPath();
      for (let j = 0; j <= 180; j++) {
        const a = direction(l, j * 2);
        const x = mid + extent * a.dot(b.right),
          y = mid - extent * a.dot(b.up);
        if (j === 0 || a.dot(b.front) > 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    for (let dec = -60; dec <= 60; dec += 30) {
      ctx.beginPath();
      for (let j = 0; j <= 180; j++) {
        const a = direction(j * 2, dec),
          x = mid + extent * a.dot(b.right),
          y = mid - extent * a.dot(b.up);
        if (j === 0 || a.dot(b.front) > 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.stroke();
    }
    if (hubbleMpc <= v.radius) ring(hubbleMpc * scale, "#9fcafa8c", [6, 6]);
  }
  const img = ctx.getImageData(0, 0, dimension, dimension),
    buff = img.data;
  const totals = layers.map(() => 0);
  const { right, up, front } = b,
    r2 = v.radius * v.radius;
  const thin = v.half < 1 || v.offset !== 0;
  // Accumulate each survey separately so dense sightlines keep their identifying hue.
  const accumulator = new Float32Array(dimension * dimension);
  const occupied = new Int32Array(accumulator.length);
  let filled = 0,
    active = -1;
  function flush() {
    if (active < 0) return;
    const color = rgb[active];
    for (let i = 0; i < filled; i++) {
      const k = occupied[i];
      const a = Math.min(0.98, 1 - Math.pow(1 + accumulator[k], -0.75));
      for (let h = 0; h < 3; h++)
        buff[4 * k + h] += a * (color[h] - buff[4 * k + h]);
      accumulator[k] = 0;
    }
    filled = 0;
  }
  function paintPixel(k: number, weight: number) {
    if (!accumulator[k]) occupied[filled++] = k;
    accumulator[k] += weight;
  }
  const rich = clouds.filter((c) => c.layer === 2).length > 1;
  for (const c of clouds) {
    if (!v.show[c.layer]) continue;
    if (active !== c.layer) {
      flush();
      active = c.layer;
    }
    const arr = c.xyz,
      alpha = [1.1, 0.64, rich ? 0.14 : 1.4, 3.1, 4, 6][c.layer];
    for (let j = 0; j < arr.length; j += 3) {
      const x = arr[j],
        y = arr[j + 1],
        z = arr[j + 2];
      if (x * x + y * y + z * z > r2) continue;
      const depth = (x * front.x + y * front.y + z * front.z) / v.radius;
      if (thin && Math.abs(depth - v.offset) > v.half) continue;
      totals[c.layer]++;
      const px = mid + scale * (x * right.x + y * right.y + z * right.z),
        py = mid - scale * (x * up.x + y * up.y + z * up.z);
      const k = dimension * Math.floor(py) + Math.floor(px),
        intensity = alpha * (0.79 + depth * 0.21);
      paintPixel(k, intensity);
      if (c.layer >= 3 || thin || v.radius < 2200) {
        const spill = c.layer >= 4 ? 0.68 : 0.36;
        paintPixel(k + 1, intensity * spill);
        paintPixel(k + dimension, intensity * spill);
        paintPixel(k + 1 + dimension, intensity * spill);
      }
    }
  }
  flush();
  ctx.putImageData(img, 0, 0);
  ring(extent, horizon ? "#a6b8c6" : "#55778e");
  if (whole) ring(at, "#f5c18d");
  ctx.textAlign = "center";
  ctx.font = "17px ui-monospace,monospace";
  ctx.fillStyle = "#c2d8ea";
  ctx.fillText(horizon ? "PARTICLE HORIZON" : "RADIAL CUT", mid, 32);
  ctx.fillStyle = whole ? "#f9c897" : "#9bb8cb";
  ctx.fillText(whole ? "LAST SCATTERING" : "COMOVING DISTANCE", mid, 1022);
  ctx.font = "16px system-ui";
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffefd5";
  ctx.shadowColor = "#000";
  ctx.shadowBlur = 5;
  ctx.lineWidth = 4;
  ctx.strokeStyle = "#02080c";
  ctx.strokeText("Observer", mid + 10, mid + 23);
  ctx.fillText("Observer", mid + 10, mid + 23);
  if (v.rings && whole && !selected && v.show[5] && totals[5]) {
    const beam = clouds.find((c) => c.layer === 5)!;
    let far = beam.record(0);
    for (let i = 1; i < beam.count; i++) {
      const a = beam.record(i);
      if (a.z > far.z) far = a;
    }
    const p = project(v, far);
    if (p.inside) {
      ctx.textAlign = p.x < mid ? "left" : "right";
      ctx.fillStyle = "#fff4be";
      ctx.strokeText("JADES · z " + far.z.toFixed(2), p.x, p.y - 13);
      ctx.fillText("JADES · z " + far.z.toFixed(2), p.x, p.y - 13);
    }
  }
  ring(6, "#ffffeb");
  if (selected && v.show[selected.layer]) {
    const s = project(v, selected);
    if (s.inside) {
      ctx.strokeStyle = "#ffe7af";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(mid, mid);
      ctx.lineTo(s.x, s.y);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(s.x, s.y, 10, 0, 2 * Math.PI);
      ctx.strokeStyle = "#ffdd96";
      ctx.stroke();
      ctx.textAlign = s.x > mid ? "right" : "left";
      ctx.fillText(
        layers[selected.layer].name,
        s.x + (s.x > mid ? -12 : 12),
        s.y - 14,
      );
    }
  }
  ctx.shadowBlur = 0;
  return totals;
}
export function nearest(clouds: Cloud[], v: View, px: number, py: number) {
  const { right, up, front } = basis(v.yaw, v.pitch),
    scale = extent / v.radius;
  let best = 13 ** 2,
    hit: Selection | undefined;
  for (const c of clouds) {
    if (!v.show[c.layer]) continue;
    const arr = c.xyz;
    for (let i = 0; i < arr.length; i += 3) {
      const x = arr[i],
        y = arr[i + 1],
        z = arr[i + 2];
      if (x * x + y * y + z * z > v.radius ** 2) continue;
      const dx = mid + (x * right.x + y * right.y + z * right.z) * scale - px;
      if (dx * dx > best) continue;
      const dy = mid - (x * up.x + y * up.y + z * up.z) * scale - py;
      const dist = dx * dx + dy * dy;
      if (
        dist > best ||
        Math.abs(
          (x * front.x + y * front.y + z * front.z) / v.radius - v.offset,
        ) > v.half
      )
        continue;
      best = dist;
      hit = { ...c.record(i / 3), layer: c.layer };
    }
  }
  return hit;
}
