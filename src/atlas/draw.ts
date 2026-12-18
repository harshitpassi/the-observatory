import { markAt, type DesLayer } from "./desSpace";
import { distanceAt } from "./quasars";
import type { positions } from "./quasars";
import { Vector3 as V } from "three";
import {
  AU,
  format,
  PC,
  MPC,
  core,
  gal,
  solarMarks,
  features,
  nearby,
  direction,
  comoving,
  type Mark,
  type Catalog,
} from "./space";
export interface Camera {
  log: number;
  center: V;
  yaw: number;
  tilt: number;
  selected: string;
  slab: number;
}
export interface Hit {
  x: number;
  y: number;
  mark: Mark;
}
export function buildLayers(catalog: Catalog | null) {
  const marks = [
    ...solarMarks,
    ...features,
    ...(catalog ? nearby(catalog) : []),
  ];
  const stars =
    catalog?.hip.data.map(([, a, b, p, m]) => ({
      p: direction(a, b).multiplyScalar((PC * 1000) / p),
      m,
    })) ?? [];
  const deep = new Float32Array((catalog?.deep?.data.length ?? 0) * 3);
  const distances = new Map<number, number>();
  catalog?.deep?.data.forEach(([, ra, dec, z], i) => {
    if (!distances.has(z)) distances.set(z, comoving(z));
    direction(ra, dec)
      .multiplyScalar(distances.get(z)!)
      .toArray(deep, i * 3);
  });
  const galaxies =
    catalog?.galaxies.data.map(([, a, b, cz, k]) => ({
      p: direction(a, b).multiplyScalar(comoving(cz / 299792.458)),
      m: k,
    })) ?? [];
  // Illustrative stellar density, separate from both observational layers.
  let seed = 98730;
  const rng = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const axis = gal(90, 0),
    normal = gal(0, 90),
    radial = gal(0, 0);
  const disk = Array.from({ length: 34000 }, (_, i) => {
    const r = 52000 * Math.pow(rng(), 1.47),
      phase =
        ((i % 4) * Math.PI) / 2 +
        Math.log(1 + r / 3700) * 3.9 +
        (rng() + rng() - 1) * (0.72 + 5000 / (r + 2000));
    return {
      p: core
        .clone()
        .addScaledVector(axis, r * Math.sin(phase))
        .addScaledVector(radial, r * Math.cos(phase))
        .addScaledVector(
          normal,
          (rng() + rng() - 1) * (1000 + 4500 * Math.exp(-r / 6500)),
        ),
      m: r,
    };
  });
  return {
    marks,
    clusters: [] as Mark[],
    des: undefined as DesLayer | undefined,
    stars,
    galaxies,
    disk,
    deep,
    quasars: [] as ReturnType<typeof positions>,
  };
}
export function draw(
  canvas: HTMLCanvasElement,
  view: Camera,
  layers: ReturnType<typeof buildLayers>,
) {
  const { log, center, yaw, tilt, selected, slab } = view,
    span = 10 ** log;
  const d = Math.min(window.devicePixelRatio, 1.5),
    w = canvas.clientWidth,
    h = canvas.clientHeight;
  if (!w || !h) return [];
  if (
    canvas.width !== Math.floor(w * d) ||
    canvas.height !== Math.floor(h * d)
  ) {
    canvas.width = w * d;
    canvas.height = h * d;
  }
  const ctx = canvas.getContext("2d")!;
  ctx.setTransform(d, 0, 0, d, 0, 0);
  ctx.fillStyle = "#030609";
  ctx.fillRect(0, 0, w, h);
  const { normal, oz, screen, scale, right, up, ox, oy } = projection(
    yaw,
    tilt,
    center,
    w,
    h,
    span,
  );
  const hits: Hit[] = [],
    used: number[][] = [];
  if (span > 240 * MPC && layers.deep.length) {
    // The two narrow 2dF survey strips are a sampling footprint, not cosmic boundaries.
    const pw = canvas.width,
      ph = canvas.height,
      buffer = ctx.createImageData(pw, ph),
      pixels = buffer.data,
      a = layers.deep;
    const intensity = Math.min(1, span / (500 * MPC));
    for (let i = 0; i < a.length; i += 3) {
      const X = a[i],
        Y = a[i + 1],
        Z = a[i + 2];
      if (
        Math.abs(X * normal.x + Y * normal.y + Z * normal.z - oz) >
        slab * span * 0.5
      )
        continue;
      const x = Math.floor(
          d * (ox + (X * right.x + Y * right.y + Z * right.z) * scale),
        ),
        y = Math.floor(d * (oy - (X * up.x + Y * up.y + Z * up.z) * scale));
      if (x < 0 || x >= pw || y < 0 || y >= ph) continue;
      const index = (y * pw + x) * 4;
      pixels[index] = 100;
      pixels[index + 1] = 175;
      pixels[index + 2] = 225;
      pixels[index + 3] += 145 * intensity;
    }
    ctx.putImageData(buffer, 0, 0);
    ctx.globalCompositeOperation = "destination-over";
    ctx.fillStyle = "#030609";
    ctx.fillRect(0, 0, w, h);
  }
  ctx.globalCompositeOperation = "lighter";
  if (span > 4800 * MPC) {
    for (const { p, z } of layers.quasars) {
      if (Math.abs(p.dot(normal) - oz) > slab * span * 0.5) continue;
      const [x, y] = screen(p);
      ctx.fillStyle = z >= 5 ? "#ffe5a2" : z >= 4 ? "#ff927bba" : "#ab8bf58c";
      const size = z >= 5 ? 3 : z >= 4 ? 2 : 1.35;
      ctx.fillRect(x - size / 2, y - size / 2, size, size);
    }
  }
  if (layers.des && span > 10 * MPC) {
    const { coords, records } = layers.des;
    const pointSize = Math.max(1.24, Math.min(3, (1650 * MPC) / span));
    ctx.globalAlpha = Math.min(0.96, Math.max(0.54, (870 * MPC) / span));
    for (let k = 0; k < coords.length; k += 3) {
      const a = coords[k],
        b = coords[k + 1],
        c = coords[k + 2];
      if (
        Math.abs(a * normal.x + b * normal.y + c * normal.z - oz) >
        slab * span * 0.5
      )
        continue;
      const x = ox + (a * right.x + b * right.y + c * right.z) * scale,
        y = oy - (a * up.x + b * up.y + c * up.z) * scale;
      if (x < 0 || x >= w || y < 0 || y >= h) continue;
      ctx.fillStyle =
        records.getFloat32((k / 3) * 32 + 16, true) <= 0.65
          ? "#61f2c1"
          : "#ff9774";
      ctx.fillRect(x - pointSize / 2, y - pointSize / 2, pointSize, pointSize);
    }
    ctx.globalAlpha = 1;
  }
  const cloud = (rows: typeof layers.stars, kind: string) => {
    for (let i = 0; i < rows.length; i++) {
      const { p, m } = rows[i],
        z = (p.dot(normal) - oz) / span;
      if (Math.abs(z) > slab * 0.5) continue;
      const x = ox + p.dot(right) * scale,
        y = oy - p.dot(up) * scale;
      if (x < 0 || x > w || y < 0 || y > h) continue;
      const galaxy = kind === "galaxy",
        disk = kind === "disk";
      const size = disk
        ? 1.25
        : galaxy
          ? Math.max(0.9, Math.min(2.1, 1.18 + (11.75 - m) * 0.33))
          : Math.max(1.1, Math.min(4, 2.4 - m * 0.12));
      ctx.globalAlpha =
        (disk
          ? 0.31
          : galaxy
            ? Math.max(0.1, Math.min(0.66, (330 * MPC) / span))
            : 0.69) * Math.max(0.22, 1 - Math.abs(z) / slab);
      ctx.fillStyle = disk
        ? m < 11000
          ? "#ffc083"
          : "#8cbbed"
        : galaxy
          ? m < 10.5
            ? "#ffd3a5"
            : "#90bcd9"
          : "#e6eee6";
      ctx.fillRect(x, y, size, size);
      if (size > 1.55 || disk) {
        ctx.globalAlpha *= 0.12;
        ctx.fillRect(x - 1.5, y - 1.5, size + 3, size + 3);
      }
    }
  };
  if (span > 2 && span < 38000) cloud(layers.stars, "star");
  if (span > 2200 && span < 2.5e6) cloud(layers.disk, "disk");
  if (span > 7e6) cloud(layers.galaxies, "galaxy");
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  if (span > 1000 * AU && span < 7) {
    const [x, y] = screen(new V());
    for (const r of [5000, 100000]) {
      ctx.strokeStyle = "#849fb966";
      ctx.setLineDash([3, 6]);
      ctx.beginPath();
      ctx.arc(x, y, r * AU * scale, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (x + r * AU * scale < w - 75) {
        ctx.fillStyle = "#9aaab5";
        ctx.fillText(r.toLocaleString() + " AU", x + r * AU * scale + 5, y - 5);
      }
    }
  }
  ctx.font = "12px -apple-system, sans-serif";
  const candidates = layers.marks
    .filter((m) => {
      if (m.name === selected) return true;
      if (m.kind.startsWith("JPL")) {
        if (m.name === "Sun") return span < 9e5;
        if (span > 1000 * AU) return false;
        if (
          [
            "Moon",
            "Io",
            "Europa",
            "Ganymede",
            "Callisto",
            "Enceladus",
            "Titan",
            "Charon",
          ].includes(m.name) &&
          span > 1.5 * AU
        )
          return false;
        return true;
      }
      if (m.name === "Milky Way") return span > 25000 && span < 4e7;
      if (m.kind === "Nearby galaxy catalog") return span > 50000 && span < 9e7;
      return span > 4e7;
    })
    .sort((a, b) => priority(b) - priority(a));
  function priority(m: Mark) {
    return m.name === selected
      ? 20
      : [
            "Jupiter",
            "Sun",
            "Milky Way",
            "Andromeda",
            "Triangulum",
            "Earth",
            "Boötes Void",
            "Shapley",
            "Eridanus",
            "Europa",
            "Laniakea",
          ].includes(m.name)
        ? 10
        : 1;
  }
  for (const mark of candidates) {
    const [x, y] = screen(mark.pos),
      chosen = selected === mark.name;
    if (Math.abs(mark.pos.dot(normal) - oz) > span * slab * 0.5 && !chosen)
      continue;
    if (x < 0 || x > w || y < 0 || y > h) continue;
    if (chosen && mark.desError && mark.redshift) {
      const unit = mark.pos.clone().normalize();
      const ends = [-1, 1].map((sign) =>
        screen(
          unit
            .clone()
            .multiplyScalar(
              distanceAt(Math.max(0, mark.redshift! + sign * mark.desError!))
                .mpc * MPC,
            ),
        ),
      );
      ctx.save();
      ctx.strokeStyle = "#ffdc8c";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.moveTo(ends[0][0], ends[0][1]);
      ctx.lineTo(ends[1][0], ends[1][1]);
      ctx.stroke();
      for (const [a, b] of ends) {
        ctx.beginPath();
        ctx.arc(a, b, 3, 0, Math.PI * 2);
        ctx.stroke();
      }
      ctx.restore();
    }
    const voidMark = !!mark.radius;
    if (mark.radius && mark.radius * scale > 5) {
      const radius = mark.radius * scale;
      ctx.save();
      ctx.strokeStyle = "#84c9fcaa";
      ctx.setLineDash([5, 5]);
      ctx.beginPath();
      ctx.arc(x, y, radius, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }
    const muted = mark.kind === "Nearby galaxy catalog" && priority(mark) < 10;
    const color = voidMark
      ? "#90d5ff"
      : chosen
        ? "#ffd297"
        : muted
          ? "#a7bdcf"
          : "#f5e4ca";
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, chosen ? 4 : muted ? 1.6 : 2.6, 0, Math.PI * 2);
    ctx.fill();
    if (chosen) {
      ctx.strokeStyle = color;
      ctx.beginPath();
      ctx.arc(x, y, 9, 0, Math.PI * 2);
      ctx.stroke();
    }
    hits.push({ x, y, mark });
    if (muted && span > 4e6) continue;
    const label = mark.name,
      width = ctx.measureText(label).width;
    const lx = x + 14 + width > w ? x - width - 13 : x + 12,
      ly = y - 6;
    if (
      used.some(
        ([a, b, c]) =>
          ly > b - 18 && ly < b + 18 && lx < a + c + 13 && lx + width > a - 13,
      )
    )
      continue;
    used.push([lx, ly, width]);
    ctx.fillStyle = "#030609c9";
    ctx.fillRect(lx - 3, ly - 12, width + 6, 16);
    ctx.fillStyle = color;
    ctx.fillText(label, lx, ly);
  }
  if (span >= 10 * MPC)
    for (const mark of layers.clusters) {
      if (
        mark.name === selected ||
        Math.abs(mark.pos.dot(normal) - oz) > span * slab * 0.5
      )
        continue;
      const [x, y] = screen(mark.pos);
      if (x < 0 || x > w || y < 0 || y > h) continue;
      ctx.strokeStyle = mark.name.startsWith("MCXC")
        ? "#80dfddb0"
        : "#ffb568bf";
      ctx.beginPath();
      ctx.arc(x, y, mark.name.startsWith("MCXC") ? 3.4 : 2, 0, 2 * Math.PI);
      ctx.stroke();
      hits.push({ x, y, mark });
    }
  return hits;
}

// Pick in the same projected slab as the renderer. Never pick an illustrative star.
export function pickSurvey(
  layers: ReturnType<typeof buildLayers>,
  data: Catalog,
  view: Camera,
  w: number,
  h: number,
  x: number,
  y: number,
): Mark | null {
  const { yaw, tilt, center, slab } = view,
    span = 10 ** view.log;
  const { normal, oz, screen } = projection(yaw, tilt, center, w, h, span);
  const candidate = new V();
  let best = 7 ** 2,
    hit: Mark | null = null;
  const consider = (p: V, source: "deep" | "galaxies" | "hip", i: number) => {
    if (Math.abs(p.dot(normal) - oz) > span * slab * 0.5) return;
    const [sx, sy] = screen(p),
      distance = (sx - x) ** 2 + (sy - y) ** 2;
    if (distance >= best) return;
    best = distance;
    const [id, ra, dec, value, mag] = data[source].data[i];
    const star = source === "hip",
      deep = source === "deep";
    const measurement = star
      ? "Parallax " + value + " mas · V " + mag
      : deep
        ? "z = " + value + " · quality " + mag
        : "cz = " + value + " km/s · K " + mag;
    hit = {
      name: (star ? "HIP " : deep ? "2dFGRS " : "2MASS ") + id,
      pos: p.clone(),
      span,
      kind: star ? "Star · J1991.25" : "Galaxy · redshift distance",
      note:
        measurement +
        " · " +
        format(p.length()) +
        (star ? " from the Sun" : " comoving") +
        ". RA " +
        ra.toFixed(3) +
        "°, Dec " +
        dec.toFixed(3) +
        "°.",
      url:
        "https://cdsarc.cds.unistra.fr/viz-bin/cat/" +
        (star ? "I/239" : deep ? "VII/250" : "J/ApJS/199/26"),
    };
  };
  if (span > 2 && span < 38000)
    layers.stars.forEach((s, i) => consider(s.p, "hip", i));
  if (span > 7e6)
    layers.galaxies.forEach((s, i) => consider(s.p, "galaxies", i));
  if (span > 240 * MPC)
    for (let i = 0; i < layers.deep.length; i += 3)
      consider(candidate.fromArray(layers.deep, i), "deep", i / 3);
  if (span > 4800 * MPC)
    for (const { p, id, ra, dec, z, gyr } of layers.quasars) {
      if (Math.abs(p.dot(normal) - oz) > slab * span * 0.5) continue;
      const [sx, sy] = screen(p),
        distance = (sx - x) ** 2 + (sy - y) ** 2;
      if (distance >= best) continue;
      best = distance;
      hit = {
        name: "SDSS J" + id,
        pos: p,
        span,
        kind: "Quasar · DR16Q",
        redshift: z,
        note:
          "Catalog z = " +
          z +
          " · " +
          gyr.toFixed(2) +
          " billion years of lookback time · " +
          format(p.length()) +
          " comoving. J2000 RA " +
          ra +
          "°, Dec " +
          dec +
          "°. Catalog redshifts may be uncertain.",
        url: "https://cdsarc.cds.unistra.fr/viz-bin/cat/VII/289",
      };
    }
  if (layers.des && span > 10 * MPC) {
    const { coords } = layers.des;
    let found = -1;
    for (let k = 0; k < coords.length; k += 3) {
      const p = candidate.fromArray(coords, k);
      if (Math.abs(p.dot(normal) - oz) > slab * span * 0.5) continue;
      const [sx, sy] = screen(p),
        distance = (sx - x) ** 2 + (sy - y) ** 2;
      if (distance < best) {
        best = distance;
        found = k / 3;
      }
    }
    if (found >= 0) hit = markAt(layers.des, found);
  }
  return hit;
}

function projection(
  yaw: number,
  tilt: number,
  center: V,
  w: number,
  h: number,
  span: number,
) {
  const right = new V(Math.cos(yaw), Math.sin(yaw), 0);
  const up = new V(
    -Math.sin(yaw) * Math.sin(tilt),
    Math.cos(yaw) * Math.sin(tilt),
    Math.cos(tilt),
  );
  const normal = right.clone().cross(up);
  const scale = w / span,
    cx = w * 0.5,
    cy = h * 0.48;
  const ox = cx - center.dot(right) * scale,
    oy = cy + center.dot(up) * scale,
    oz = center.dot(normal);
  const screen = (p: V) => [ox + p.dot(right) * scale, oy - p.dot(up) * scale];

  return { normal, oz, screen, scale, right, up, ox, oy };
}
