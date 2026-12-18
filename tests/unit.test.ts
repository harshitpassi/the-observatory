import { test, expect } from "vitest";
import { observer, diameter, moon, interpolate, rad } from "../src/astro";
import states from "../data/curated/states.json";
import pin from "../data/curated/frame.json";
import { frame, rank } from "../src/catalog";
import { Vector3 } from "three";
test("reference and actual angular size", () => {
  expect(diameter(71492, 671000)).toBeCloseTo(12.23, 1);
  const o = observer(-76);
  console.log({
    diameter: o.angle,
    alt: o.alt,
    solar: o.solar,
    ratio: o.angle / moon,
  });
  expect(o.alt).toBeGreaterThan(o.angle / 2);
  expect(observer(-2.435).alt).toBeGreaterThan(89.9);
  expect(observer(177.565).alt).toBeLessThan(-89.9);
});
test("ray-sphere intersection matches analytic projected diameter", () => {
  for (const d of [200000, 667000, 1300000])
    for (const fov of [50, 90]) {
      const lens = Math.tan((fov * rad) / 2);
      let hits = 0;
      for (let i = 0; i < 10000; i++) {
        const x = ((2 * (i + 0.5)) / 10000 - 1) * lens;
        if (d * d * (1 - 1 / (1 + x * x)) < 71492 ** 2) hits++;
      }
      expect(
        Math.abs(
          hits / ((10000 * Math.tan((diameter(71492, d) * rad) / 2)) / lens) -
            1,
        ),
      ).toBeLessThan(0.01);
    }
});
test("held-out odd Horizons samples, 20 minute knots", () => {
  const approx = (id: keyof typeof states) =>
    states[id].rows.filter((_, i) => i % 2 === 0);
  for (const [a, b, limit] of [
    ["502", "599", 5],
    ["399", "10", 100],
    ["599", "10", 100],
  ] as const) {
    const x = approx(a),
      y = approx(b);
    let max = 0;
    for (let i = 1; i < 1009; i += 2) {
      const err = (id: keyof typeof states, r: number[][]) =>
        new Vector3(...interpolate(r, i * 600, 1200)).sub(
          new Vector3(...states[id].rows[i]),
        );
      max = Math.max(max, err(a, x).distanceTo(err(b, y)));
    }
    console.log(a, b, max, "km");
    expect(max).toBeLessThan(limit);
    expect(() => interpolate(x, 604801, 1200)).toThrow();
  }
});
test("2018 image featured in 2026, unknown capture and derivative", () => {
  const base = frame.parse(pin);
  const old = {
    ...base,
    id: "feature",
    productId: "feature",
    sha256: "a".repeat(64),
    published: "2026-11-22",
    capture: {
      ...base.capture!,
      start: "2018",
      end: "2018",
      precision: "year" as const,
    },
  };
  const newer = { ...base, capture: { ...base.capture!, end: "2024-06-13" } };
  const rows = [
    old,
    { ...old, id: "copy" },
    newer,
    {
      ...base,
      id: "unknown",
      productId: "unknown",
      capture: null,
      sha256: "b".repeat(64),
    },
  ];
  expect(rank(rows).map((x) => x.id)).toEqual([newer.id, "copy", "unknown"]);
  expect(rank(rows, true)[0].published).toBe("2026-11-22");
  expect(() => frame.parse({ ...pin, credit: " " })).toThrow();
});

import { vi } from "vitest";
import { get, validate } from "../tools/ingest/io";
import { createHash } from "node:crypto";
import { bookmark, bookmarkSchema, readCamera } from "../src/tours/bookmarks";
import { initial } from "../src/tours/chapter";
test("same content preserves attribution and does not mutate input", () => {
  const a = frame.parse(pin);
  const merged = rank([a, { ...a, id: "other", credit: "Second processor" }]);
  expect(merged).toHaveLength(1);
  expect(merged[0].credit).toContain("Second processor");
  expect(a.credit).toBe(pin.credit);
});
test("reject malformed precision, impossible calendar dates and unreviewed sources", () => {
  for (const start of ["2023-02-29", "2017", "bad"])
    expect(
      frame.safeParse({
        ...pin,
        capture: { ...pin.capture, start, end: start },
      }).success,
    ).toBe(false);
  expect(
    frame.safeParse({ ...pin, publisherPage: "https://example.org/unreviewed" })
      .success,
  ).toBe(false);
});
test("cached view rejects out of coverage epochs and unsafe zoom", () => {
  const b = bookmark({ ...initial, t: 55 }, ["Jupiter"]);
  expect(bookmarkSchema.parse(b).view.t).toBe(55);
  expect(bookmarkSchema.safeParse({ ...b, epoch: "2040" }).success).toBe(false);
  expect(
    bookmarkSchema.safeParse({ ...b, view: { ...b.view, fov: 0 } }).success,
  ).toBe(false);
  expect(readCamera()).toEqual(initial);
});
test("truncated image rejected even with matching digest", async () => {
  const b = Buffer.from([255, 216, 255, 224, 0, 16]);
  await expect(
    validate(
      {
        ...frame.parse(pin),
        sha256: createHash("sha256").update(b).digest("hex"),
      },
      b,
    ),
  ).rejects.toThrow();
});
test("redirect denies unreviewed host before any second request", async () => {
  const mock = vi.fn(
    async () =>
      new Response(null, {
        status: 302,
        headers: { Location: "https://example.org" },
      }),
  );
  vi.stubGlobal("fetch", mock);
  try {
    await expect(get(pin.downloadUrl)).rejects.toThrow("Unreviewed");
    expect(mock).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
  }
});
test("rate limit and timeout terminate after bounded retries", async () => {
  vi.useFakeTimers();
  try {
    for (const failure of ["429", "timeout"]) {
      const mock = vi.fn(async () => {
        if (failure === "timeout") throw new Error("timeout");
        return new Response(null, {
          status: 429,
          headers: { "retry-after": "2" },
        });
      });
      vi.stubGlobal("fetch", mock);
      const rejected = expect(get(pin.downloadUrl)).rejects.toThrow(failure);
      await vi.runAllTimersAsync();
      await rejected;
      expect(mock).toHaveBeenCalledTimes(3);
    }
  } finally {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
import { europaLabel } from "../src/render/sky";
import { distance } from "../src/tours/chapter";
test("Europa label enters only when its true-scale location reaches the viewport", () => {
  expect(europaLabel(0, 0, distance(35), 60, 1440, 900)).toBeNull();
  const label = europaLabel(0, 0, distance(41), 60, 1440, 900);
  expect(label?.left).toBeGreaterThan(60);
  expect(label?.left).toBeLessThan(1380);
});
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { publish } from "../tools/ingest/atomic";
test("interruption before atomic switch preserves previous catalog and recovers", () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), "catalog-"));
  const file = path.join(dir, "manifest.json");
  try {
    publish(file, { revision: 1 });
    const rename = fs.renameSync;
    const spy = vi.spyOn(fs, "renameSync").mockImplementation((src, dst) => {
      if (dst === file) throw Error("interrupted");
      rename(src, dst);
    });
    try {
      expect(() => publish(file, { revision: 2 }, true)).toThrow("interrupted");
    } finally {
      spy.mockRestore();
    }
    expect(JSON.parse(fs.readFileSync(file, "utf8")).revision).toBe(1);
    expect(fs.readdirSync(dir).filter((x) => x.endsWith(".tmp"))).toEqual([]);
    publish(file, { revision: 3 }, true);
    expect(
      JSON.parse(fs.readFileSync(file + ".previous", "utf8")).revision,
    ).toBe(1);
    expect(JSON.parse(fs.readFileSync(file, "utf8")).revision).toBe(3);
  } finally {
    fs.rmSync(dir, { recursive: true, force: true });
  }
});
import {
  comoving,
  features,
  solarMarks,
  MPC,
  AU,
  centerFor,
  stops,
  jupiter,
  gal,
  PC,
  nearby,
  type Catalog,
} from "../src/atlas/space";
test("atlas spans the chapter, heliocentric snapshot and distant supervoid", () => {
  expect(solarMarks).toHaveLength(18);
  expect(
    solarMarks.find((m) => m.name === "Europa")!.pos.distanceTo(jupiter) *
      9460730472580.8,
  ).toBeCloseTo(667204, 0);
  expect(centerFor(Math.log10(stops[0][1])).distanceTo(jupiter)).toBeLessThan(
    1e-12,
  );
  expect(centerFor(Math.log10(108 * AU)).length()).toBe(0);
  expect(stops.every((s, i) => !i || s[1] > stops[i - 1][1])).toBe(true);
  expect(comoving(0.22) / MPC).toBeGreaterThan(880);
  expect(comoving(0.22) / MPC).toBeLessThan(910);
  expect(
    features.find((m) => m.name === "Eridanus")!.radius! / MPC,
  ).toBeCloseTo(314.29, 1);
  expect(gal(0, 0).dot(gal(90, 0))).toBeCloseTo(0, 8);
  expect(gal(209, -57).length()).toBeCloseTo(1, 8);
  const andromeda = nearby({
    group: { data: [["Andromeda", 10.68, 41.27, 783, 0]] },
  } as Catalog)[0];
  expect(andromeda.pos.length() / PC).toBeCloseTo(783000, 2);
});
import { buildLayers, pickSurvey } from "../src/atlas/draw";
test("only visible catalog points are selectable in a thin depth slice", () => {
  const src = { credit: "fixture", count: 1 };
  const catalog: Catalog = {
    hip: { ...src, data: [["999", 0, 0, 100, 2]] },
    deep: { ...src, data: [["123", 0, 0, 0.18, 4]] },
    group: { ...src, data: [] },
    galaxies: { ...src, data: [] },
  };
  const layers = buildLayers(catalog);
  const camera = {
    log: 2,
    center: new Vector3(),
    yaw: 0,
    tilt: 0,
    slab: 1,
    selected: "",
  };
  const star = pickSurvey(
    layers,
    catalog,
    camera,
    1000,
    800,
    500 + PC * 100,
    384,
  );
  expect(star?.name).toBe("HIP 999");
  expect(star?.note).toContain("100 mas");
  expect(
    pickSurvey(layers, catalog, { ...camera, log: 5 }, 1000, 800, 500, 384),
  ).toBeNull();
  const wide = { ...camera, log: Math.log10(2400 * MPC) };
  const galaxy = pickSurvey(
    layers,
    catalog,
    wide,
    1000,
    800,
    500 + (1000 * comoving(0.18)) / (2400 * MPC),
    384,
  );
  expect(galaxy?.name).toBe("2dFGRS 123");
  expect(galaxy?.note).toContain("z = 0.18");
  expect(
    pickSurvey(
      layers,
      catalog,
      { ...wide, center: new Vector3(0, 500 * MPC, 0), slab: 0.03 },
      1000,
      800,
      500 + (1000 * comoving(0.18)) / (2400 * MPC),
      384,
    ),
  ).toBeNull();
});
import { partition, readTiles, visible } from "../src/atlas/octree";
import { utc, epochSeconds, limit } from "../src/atlas/Motion";
import chapter from "../data/curated/chapter.json";
test("UTC anchors preserve chapter and refuse extrapolation", () => {
  expect(
    Math.abs(Date.parse(utc(epochSeconds)) - Date.parse(chapter.utc)),
  ).toBeLessThan(2);
  expect(() => utc(limit + 1)).toThrow();
});
test("a late tile cannot overwrite the active view", async () => {
  const controller = new AbortController();
  const result = readTiles(
    [{ center: [0, 0, 0], half: 1, count: 1, file: "a".repeat(64) }],
    controller.signal,
    async () => {
      controller.abort();
      return [["x", 1, 2, 3, 4]];
    },
  );
  await expect(result).rejects.toThrow();
});
test("spatial index counts and culls off-axis cells", () => {
  const root = partition(
    [
      ["a", 0, 0, 1000, 1],
      ["b", 180, 0, 1000, 1],
    ],
    (r) => r[0][0],
    1,
  );
  expect(root.children?.map((c) => c.count)).toEqual([1, 1]);
  const center = new Vector3(comoving(1000 / 299792.458), 0, 0);
  expect(
    visible(
      root,
      { log: 5, yaw: 0, tilt: 0, slab: 1, center, selected: "" },
      1,
    ).map((c) => c.file),
  ).toEqual(["a"]);
});
import samples from "./wmap-reference.json";
import { pixel, skyAt } from "../src/sky/healpix";
test("WMAP nested HEALPix matches 128 independent Astropy positions", () => {
  for (const [l, b, n] of samples) expect(pixel(l, b)).toBe(n);
  expect(skyAt(0.5, 0.5, 0)?.lon).toBe(0);
  expect(skyAt(0, 0, 0)).toBeNull();
});
import { distanceAt, positions } from "../src/atlas/quasars";
test("DR16Q distances agree with Astropy FlatLambdaCDM H0=70 Om0=.3 Tcmb0=0", () => {
  for (const [z, d, t] of [
    [3, 6355.6854363, 11.35445676],
    [4, 7170.3664145, 11.95098234],
    [5, 7775.3704955, 12.31222604],
    [6, 8246.9200282, 12.550007],
    [7, 8627.6023232, 12.71616996],
  ]) {
    const { mpc, gyr } = distanceAt(z);
    expect(Math.abs(mpc - d)).toBeLessThan(0.002);
    expect(Math.abs(gyr - t)).toBeLessThan(0.00001);
  }
});
test("a quasar beyond the local surveys resolves to the correct redshift and ID", () => {
  const empty = { data: [], count: 0, credit: "fixture" },
    catalog = { hip: empty, group: empty, deep: empty, galaxies: empty };
  const layers = buildLayers(catalog);
  layers.quasars = positions([["fixture", 0, 0, 4]]);
  const camera = {
    log: Math.log10(28500 * MPC),
    center: new Vector3(),
    yaw: 0,
    tilt: 0,
    slab: 1,
    selected: "",
  };
  const select = () =>
    pickSurvey(
      layers,
      catalog,
      camera,
      1000,
      800,
      500 + (1000 * 7170.3664) / 28500,
      384,
    );
  expect(select()?.name).toBe("SDSS Jfixture");
  expect(select()?.note).toContain("11.95 billion years");
  layers.quasars = [];
  expect(select()).toBeNull();
});

import {
  epoch as lightCone,
  today as nowModel,
  lastScattering,
} from "../src/sky/cosmology";
test("past light cone matches Astropy FlatLambdaCDM including radiation and massless neutrinos", () => {
  expect(nowModel.age).toBeCloseTo(13.790686825, 7);
  expect(nowModel.distance).toBeCloseTo(14144.387019, 4);
  for (const [z, d, age, angular, luminosity] of [
    [0.1, 434.1068931, 12.440689504, 394.64263, 477.517582],
    [3, 6504.586369, 2.13842546, 1626.146592, 26018.34547],
    [7, 8806.64354, 0.7585219736, 1100.83044, 70453.1483],
    [20, 10946.05869, 0.1775738721, 521.24089, 229867.23248],
    [lastScattering, 13864.27757, 0.00037117261, 12.708794, 15124817.68686],
  ]) {
    const v = lightCone(z);
    expect(v.comoving).toBeCloseTo(d, 4);
    expect(v.age).toBeCloseTo(age, 8);
    expect(v.angular).toBeCloseTo(angular, 4);
    expect(v.luminosity).toBeCloseTo(luminosity, 2);
  }
  expect(lightCone(0).lookback).toEqual(0);
  expect(() => lightCone(-1)).toThrow();
});

import { surveyRadius } from "../src/sky/cosmology";
test("the quasar projection tracks the full radiation model across its radial grid", () => {
  for (const z of [3, 3.0005, 3.1415926, 4.9821, 5.7005, 6.999438, 7])
    expect(Math.abs(surveyRadius(z) - lightCone(z).comoving)).toBeLessThan(
      0.0001,
    );
  expect(() => surveyRadius(7.1)).toThrow();
});
import { lightPath, pathAt } from "../src/sky/lightPath";
test("light from the highest redshift JADES example meets the observer today", () => {
  const path = lightPath(13.2);
  expect(path[0].photon).toBeCloseTo(path[0].source, 10);
  expect(path[0].age).toBeCloseTo(0.32015853, 6);
  expect(path[0].stretch).toBe(1);
  expect(path.at(-1)?.photon).toBe(0);
  expect(path.at(-1)?.source).toBeCloseTo(33.27022, 4);
  expect(path.at(-1)?.stretch).toBeCloseTo(14.2, 9);
  for (let i = 1; i < path.length; i++) {
    const prev = path[i - 1],
      cur = path[i];
    expect(cur.age).toBeGreaterThan(prev.age);
    expect(cur.source).toBeGreaterThan(prev.source);
    expect(cur.photon * (1 + cur.z)).toBeLessThan(prev.photon * (1 + prev.z));
  }
  expect(() => pathAt(7, 3)).toThrow();
  expect(() => pathAt(3000, 4000)).toThrow();
});
import { covered, sectionRadius } from "../src/atlas/voids";
test("masked positions and off-plane spheres cannot create a void detection", () => {
  const mask = Array(360 * 180).fill("0");
  mask[90] = "1";
  const map = { mask: mask.join(""), bounds: [0, 332] as [number, number] };
  expect(covered(map, 100, 0, 0)).toBe(true);
  expect(covered(map, 100, 0, -1)).toBe(true);
  expect(covered(map, 100, 0, -2)).toBe(false);
  expect(covered(map, 100, -1, 0)).toBe(false);
  expect(covered(map, 333, 0, 0)).toBe(false);
  expect(covered(map, 0, 0, 0)).toBe(false);
  expect(sectionRadius(5, 3)).toBe(4);
  expect(sectionRadius(5, -3)).toBe(4);
  expect(sectionRadius(5, 5.1)).toBe(0);
});

import planckSamples from "./planck-reference.json";
import { patchAt } from "../src/sky/healpix";
test("Planck native pixels, parent positions and gnomonic center agree with Astropy", () => {
  for (const [l, b, i] of planckSamples) {
    expect(pixel(l!, b!, 11)).toBe(i);
    expect(pixel(l!, b!)).toBe(Math.floor(i! / 16));
    expect(patchAt(l!, b!, 0.5, 0.5).index).toBe(i);
  }
  expect(patchAt(0, 0, 0, 0.5).lon).toBeCloseTo(5);
  expect(patchAt(0, 0, 1, 0.5).lon).toBeCloseTo(355);
  expect(patchAt(0, 0, 0.5, 0).lat).toBeCloseTo(5);
});

import { skyPosition } from "../src/sky/healpix";
test("Sky directions round-trip through a rotated Mollweide projection", () => {
  for (const [lon, lat, n] of samples) {
    for (const offset of [0, 73, 180, 326]) {
      const [x, y] = skyPosition(lon, lat, offset);
      const sky = skyAt(x, y, offset)!;
      expect(sky.index).toBe(n);
      expect(sky.lon).toBeCloseTo((lon + 360) % 360, 8);
      expect(sky.lat).toBeCloseTo(lat, 8);
    }
  }
  expect(() => skyPosition(1, 90, 0)).toThrow();
});

import {
  associate,
  clusterMark,
  separation,
  differentDepths,
} from "../src/atlas/clusters";
import catalog from "./cluster-reference.json";
import { fieldGrid, skyCoords, projectCenter } from "../src/atlas/fieldGrid";
test("PSZ2 and MCXC keep one-to-many links, separate sky centers and missing radial positions", () => {
  const rows = associate(catalog);
  expect(rows.filter((r) => r.x && r.p)).toHaveLength(4);
  expect(rows.filter((r) => r.x?.id === "J1248.7-4118")).toHaveLength(2);
  expect(catalog.p.filter((p) => !clusterMark(p))).toHaveLength(1);
  const a = rows.find((r) => r.x?.name === "A3558")!;
  expect(a.x!.ra).toBeCloseTo(201.98958333, 6);
  expect(a.x!.dec).toBeCloseTo(-31.5025, 6);
  expect(separation(a.x!, a.p!)).toBeCloseTo(0.63, 2);
  expect(
    clusterMark(a.x!)!.pos.distanceTo(clusterMark(a.p!)!.pos),
  ).toBeGreaterThan(0);
});
test("Cluster cutouts agree with Astropy Galactic coordinates and NESTED indices", () => {
  const a = associate(catalog).find((r) => r.x?.name === "A3558")!;
  const coords = skyCoords(a.x!);
  expect(coords.lon).toBeCloseTo(311.98705038, 4);
  expect(coords.lat).toBeCloseTo(30.72630437, 4);
  const grid = fieldGrid(coords, 3);
  expect(grid.indices[(grid.indices.length - 1) / 2]).toBe(13529714);
  const [x, y] = projectCenter(coords, a.x!, 3);
  expect(x).toBeCloseTo(0.5, 7);
  expect(y).toBeCloseTo(0.5, 7);
  expect(
    associate(catalog)
      .filter(differentDepths)
      .map((r) => r.x?.id),
  ).toEqual(["J0330.0-5235"]);
});
import { neighborhood } from "../src/atlas/clusters";
test("Cluster depth and transverse offsets preserve independent comoving separations", () => {
  const origin = catalog.x.find((r) => r.name === "A3558")!;
  const near = neighborhood(catalog, origin);
  expect(near[0].distance).toBeCloseTo(0, 9);
  expect(near[1].distance).toBeCloseTo(0.0372, 4);
  for (const h of near)
    expect(Math.hypot(h.along, h.east, h.north)).toBeCloseTo(h.distance, 7);
  expect(
    neighborhood(
      catalog,
      catalog.p.find((r) => !r.z)!,
    ),
  ).toEqual([]);
});

import {
  volume,
  support,
  estimate,
  profile,
  seeded,
  type Tracer,
} from "../src/atlas/voidProfile";
test("Survey shell controls distinguish a missing wedge from a galaxy deficit", () => {
  const sphere = {
    mask: "1".repeat(64800),
    bounds: [0, 30] as [number, number],
  };
  const half = { ...sphere, mask: "1".repeat(32400) + "0".repeat(32400) };
  const center = { x: 0, y: 0, z: 0, re: 10 };
  expect(volume(sphere)).toBeCloseTo(4 * Math.PI * 9000, 5);
  expect(volume(half)).toBeCloseTo(volume(sphere) / 2, 5);
  expect(support(half, center, 2)).toBeCloseTo(0.5, 1);
  expect(support(half, { ...center, y: -15 }, 0)).toBe(0);
  expect(estimate(0, 42, 0).ratio).toBeNull();
  expect(estimate(0, 42, 0.19).interval).toBeNull();
  expect(estimate(0, 42, 1).interval).toEqual([0, 1 / 42]);
  expect(estimate(50, 100, 0.5).ratio).toBe(1);
  const rng = seeded(9173);
  const rows: Tracer[] = Array.from({ length: 60000 }, (_, i) => {
    const r = 30 * Math.cbrt(rng()),
      t = 2 * Math.PI * rng(),
      z = 2 * rng() - 1,
      p = r * Math.sqrt(1 - z * z);
    return [
      i,
      0,
      0,
      0,
      0,
      0,
      0,
      p * Math.cos(t),
      p * Math.sin(t),
      r * z,
      +(t < Math.PI),
    ];
  });
  const bins = profile(half, center, rows);
  for (const b of bins.slice(4)) {
    expect(Math.abs(b.raw! - 0.5)).toBeLessThan(0.075);
    expect(Math.abs(b.ratio! - 1)).toBeLessThan(0.15);
  }
  expect(profile(half, center, rows)).toEqual(bins);
});

import {
  basis,
  grid,
  mid,
  side,
  measure,
  randomCatalog,
  kernel,
} from "../src/atlas/densityGrid";
import { bootes, eridanus } from "../src/atlas/namedVoids";
test("Tilted survey coordinates round-trip around a fixed reference sphere", () => {
  for (const angle of [-90, -37, 0, 25, 90]) {
    const b = basis({
      center: bootes,
      angle,
      offset: 39,
      depth: 60,
      cell: 2.5,
      sigma: 8,
    });
    const xyz = b.world(-37, 42, 11);
    b.project(xyz).forEach((n, i) =>
      expect(n).toBeCloseTo([-37, 42, 11][i], 9),
    );
  }
  expect(Math.hypot(bootes.x, bootes.y, bootes.z)).toBeCloseTo(153.0890415, 7);
  expect(eridanus.d - eridanus.re - 50).toBeGreaterThan(332.386);
  expect(kernel(4 / 2.5).reduce((a, b) => a + b)).toBeCloseTo(1, 12);
});
test("Masked uniform control recovers the mean without filling an unsurveyed wedge", () => {
  const mask = {
    mask: "1".repeat(32400) + "0".repeat(32400),
    bounds: [0, 55] as [number, number],
  };
  const random = randomCatalog(mask, 120000);
  expect(Array.from(random.slice(0, 12))).toEqual(
    Array.from(randomCatalog(mask, 4)),
  );
  for (let i = 1; i < random.length; i += 3)
    if (random[i] < 0) throw Error("Control crossed the wedge");
  const data = grid(mask, random, random, {
    center: { x: 0, y: 0, z: 0 },
    angle: 0,
    offset: 0,
    depth: 30,
    cell: 1.25,
    sigma: 8,
  });
  const cell = mid * side + mid;
  const boundary = measure(data, cell - 1, true);
  expect(boundary.raw).toBeLessThan(0.65);
  expect(boundary.corrected).toBeCloseTo(1, 1);
  expect(measure(data, cell + 1, true).corrected).toBeNull();
  expect(measure(data, cell + 1, true).inside).toBe(false);
  expect(measure(data, cell - 20, false).corrected).toBeCloseTo(1, 1);
});

import { footprintGap, modelDistance } from "../src/atlas/namedVoids";
test("Eridanus radial uncertainty does not erase the angular survey gap", () => {
  for (const [z, d] of [
    [0.19, 543.33170758],
    [0.22, 624.22378682],
    [0.25, 703.76965335],
  ])
    expect(modelDistance(z)).toBeCloseTo(d, 6);
  const mask = Array(64800).fill("0");
  mask[90] = "1";
  expect(footprintGap(mask.join(""), { x: 1, y: 0, z: 0 })).toBe(0);
  expect(footprintGap(mask.join(""), { x: 0, y: 1, z: 0 })).toBeCloseTo(88, 7);
});

import { desDistance, unpack, markAt } from "../src/atlas/desSpace";
import { fromMap, toMap, radiusOnMap } from "../src/atlas/desProfile";
test("DES packed sky coordinates and radial interpolation reproduce Astropy", () => {
  const bytes = new Uint8Array(32),
    view = new DataView(bytes.buffer);
  view.setFloat64(0, 44.2472969282229, true);
  view.setFloat64(8, 0.906831421224333, true);
  view.setFloat32(16, 0.17487812042236328, true);
  view.setFloat32(20, 0.007970019243657589, true);
  view.setUint32(24, 330837704, true);
  const layer = unpack(bytes, 0);
  expect(markAt(layer, 0).name).toBe("DES 330837704");
  const xyz = [514.694158167253, 501.34552763472976, 11.372955612403874];
  xyz.forEach((v, i) => expect(layer.coords[i] / MPC).toBeCloseTo(v, 4));
  expect(desDistance(0.8876623511314392)).toBeCloseTo(
    Math.hypot(2154.7831052698953, 2117.7432208266787, 31.684684514498862),
    4,
  );
  expect(() => unpack(bytes.subarray(0, 31), 0)).toThrow();
});
test("DES equal-area sky projection respects the Galactic Cold Spot and the matched microwave grid", () => {
  const c = fromMap(20, 20);
  expect(c.l).toBeCloseTo(209, 4);
  expect(c.b).toBeCloseTo(-57, 4);
  for (const [x, y] of [
    [1, 1],
    [39, 0],
    [20, 20],
    [31, 27],
  ]) {
    const p = fromMap(x, y),
      xy = toMap(p.ra, p.dec);
    expect(xy[0]).toBeCloseTo(x, 7);
    expect(xy[1]).toBeCloseTo(y, 7);
  }
  expect(Math.PI * radiusOnMap(5) ** 2).toBeCloseTo(78.49, 2);
});

import {
  compareSurvey,
  fieldDensities,
  mapSample,
  type Survey,
} from "../src/atlas/desProfile";
test("DES compares disjoint areas with squared weight propagation and masks sparse cells", () => {
  const table = (values: number[]) => values.map((n) => Array(30).fill(n));
  const counts = table([5, 10, 15, 20, 25, 30, 35]);
  const s: Survey = {
    area: [1, 2, 3, 4, 5, 6, 7],
    summary: {
      count: counts,
      sum: table([10, 20, 30, 40, 50, 60, 70]),
      squares: table([20, 40, 60, 80, 100, 120, 140]),
    },
    fields: [],
    draws: Array(4).fill(counts),
    pixels: [0.49, 0.5],
    weighted: [[1, 5]],
    counts: [[1, 2]],
    objects: [],
    rows: 140,
    positive: 140,
  };
  const full = compareSurvey(s, 1, false, true);
  expect(full.control).toBe(25);
  expect(full.slices[0].ratio).toBe(1);
  expect(full.slices[0].error).toBeCloseTo(Math.sqrt(1 / 15 + 1 / 125), 9);
  expect(full.slices[0].samples).toEqual([1, 1, 1, 1]);
  const ring = compareSurvey(s, 4, true, false);
  expect(ring.control).toBe(6);
  expect(ring.slices[29].expected).toBe(75);
  expect(mapSample(s, 0, 0, true, 10)).toBeNull();
  expect(mapSample(s, 0, 1, true, 10)).toBe(1);
  const field = { ra: 0, dec: 0, id: 1, area: 4, sum: [12], count: [7] };
  expect(
    fieldDensities([field, { ...field, id: 2, area: 6 }], 0, true).map(
      (r) => r.density,
    ),
  ).toEqual([2, 3]);
});

import references from "../reports/frame-references.json";
import { direction as equatorial } from "../src/atlas/space";
test("100 DES reference positions and polar and wrap cases round-trip within one milliarcsecond", () => {
  expect(references.catalog).toHaveLength(100);
  const axes = [gal(0, 0), gal(90, 0), gal(0, 90)];
  for (const [ra, dec, l, b] of [
    ...references.catalog.map((row) => row.slice(1)),
    ...references.edges,
  ]) {
    const sky = equatorial(ra, dec);
    const [x, y, z] = axes.map((a) => a.dot(sky));
    const back = gal(
      (Math.atan2(y, x) * 180) / Math.PI,
      (Math.atan2(z, Math.hypot(x, y)) * 180) / Math.PI,
    );
    // Compare chords to avoid losing precision in acos near unity.
    for (const p of [back, gal(l, b), gal(l - 360, b), gal(l + 360, b)])
      expect(((sky.distanceTo(p) * 180) / Math.PI) * 3600000).toBeLessThan(1);
  }
});
test("Horizon distances and lookback times meet the 0.1% tolerance to z=1100", () => {
  for (const [z, d, t] of references.light) {
    const { comoving, lookback } = lightCone(z);
    if (!z) {
      expect([comoving, lookback]).toEqual([0, 0]);
      continue;
    }
    expect(Math.abs(comoving / d - 1)).toBeLessThan(0.001);
    expect(Math.abs(lookback / t - 1)).toBeLessThan(0.001);
  }
});

import { microwaveIndices } from "../src/atlas/desProfile";
test("Every Planck and WMAP ray on both DES grids matches the Astropy projection", () => {
  for (const width of [40, 10] as const) {
    const array = microwaveIndices(width);
    expect(createHash("sha256").update(array).digest("hex")).toBe(
      references.maps[width === 40 ? 0 : 1],
    );
  }
});

import {
  type Arc,
  families,
  efficiency,
  determinant,
  projectSource,
  magnificationGrid,
} from "../src/field/lensModel";
test("CATS deflections reproduce Abell 2744 source 1.1 and retain all three image IDs", () => {
  const rows = [
    [
      "1.1a",
      -35.07022475038314,
      -13.429116092482893,
      -62.98988206870611,
      -44.872886393757916,
    ],
    [
      "1.1b",
      -30.104560178455646,
      -23.800255412715803,
      -56.15853588615561,
      -59.16439082517643,
    ],
    [
      "1.1c",
      0.14272379925257056,
      -35.23256294416261,
      -15.197367889251327,
      -74.56986746503667,
    ],
  ].map(
    ([id, u, v, ax, ay]) =>
      ({ id, u, v, ax, ay, z: 1.688, source: "1.1" }) as Arc,
  );
  const map = families(rows);
  expect(map.size).toBe(1);
  expect(map.get("1.1")).toHaveLength(3);
  expect(() => families([...rows, rows[0]])).toThrow();
  expect(() => families([rows[0], { ...rows[1], z: 2 }])).toThrow();
  const q = efficiency(1.688, 0.3072),
    result = projectSource(rows, q);
  expect(q).toBeCloseTo(0.7399525881, 8);
  expect(result.x).toBeCloseTo(11.45915027, 5);
  expect(result.y).toBeCloseTo(19.89962817, 5);
  expect(result.rms).toBeCloseTo(0.10880895513, 6);
  expect(projectSource(rows, 0).rms).toBeGreaterThan(15);
  expect(efficiency(9.756, 0.3072)).toBeCloseTo(0.86995006468, 6);
  expect(() => efficiency(0.3072, 0.3072)).toThrow();
  expect(() => efficiency(NaN, 0.3072)).toThrow();
});
test("Parity and critical curves remain distinct from unknown magnification", () => {
  expect(determinant(0.2, 0.1, 0)).toBe(1);
  expect(determinant(1, 0, 1)).toBe(0);
  expect(determinant(1, 0.3, 1)).toBeLessThan(0);
  const colors = magnificationGrid(
    new Float32Array([1, 0.3, 0.7, 0, 1, 0, NaN, 0]),
    1,
  );
  expect(colors[0]).toBeGreaterThan(colors[2]);
  expect(colors[4]).toBeLessThan(colors[6]);
  expect(colors[11]).toBe(255);
  expect(colors[15]).toBe(0);
  expect(() => magnificationGrid(new Float32Array(1), 1)).toThrow();
});

import * as survey3d from "../src/sky/volumeData";
import * as render3d from "../src/sky/volumeDraw";
import { gal as galacticRay } from "../src/atlas/space";

test("survey volume respects sky orientation, radial cuts and front/back slices", () => {
  const { mid, extent, home, project, nearest } = render3d;
  const rows = [0, 180, 90, 270].map((ra) => ({
    id: String(ra),
    ra,
    dec: 0,
    z: 1,
  }));
  const c = survey3d.cloud(0, 4, (i) => rows[i]);
  const v = { ...home, yaw: 0, pitch: 0, radius: survey3d.radiusFor(1) * 2 };
  expect(project(v, rows[2]).x).toBeCloseTo(mid + extent / 2);
  expect(project(v, { ...rows[0], dec: 90 }).y).toBeCloseTo(mid - extent / 2);
  for (const offset of [-0.5, 0.5]) {
    const cut = { ...v, offset, half: 0.01 };
    expect(nearest([c], cut, mid, mid)?.id).toBe(offset > 0 ? "0" : "180");
    expect(project(cut, rows[2]).inside).toBe(false);
  }
  expect(
    nearest([c], { ...v, radius: v.radius * 0.45 }, mid, mid),
  ).toBeUndefined();
  expect(nearest([c], { ...v, show: [false] }, mid, mid)).toBeUndefined();
  expect(() => survey3d.cloud(0, 1, () => ({ ...rows[0], dec: 91 }))).toThrow();
});
test("microwave background uses the far hemisphere in the survey frame", () => {
  const axes = survey3d.basis(0, 0);
  expect(survey3d.backRay(1, 1, axes)).toBeNull();
  expect(survey3d.backRay(0, 0, axes)!.x).toBeCloseTo(-1);
  expect(survey3d.backRay(0.3, 0.4, axes)!.length()).toBeCloseTo(1);
  const pos = survey3d.skyLookup(galacticRay(209, -57));
  expect(pos.l).toBeCloseTo(209, 5);
  expect(pos.b).toBeCloseTo(-57, 5);
  expect(pos.index).toBeLessThan(12 * 128 ** 2);
});

import {
  emissionAtRadius,
  epoch as lightEpoch,
  today as lightToday,
} from "../src/sky/cosmology";
test("redshift cuts invert light travel distances up to last scattering", () => {
  for (const z of [0, 0.023, 0.65, 3, 13.2, 1089.92]) {
    const at = emissionAtRadius(lightEpoch(z).comoving)!;
    expect(at.z).toBeCloseTo(z, 4);
    expect(at.age).toBeCloseTo(lightEpoch(z).age, 5);
  }
  expect(emissionAtRadius(lightToday.distance)).toBeNull();
});

import * as coneCells from "../src/atlas/coneGrid";
test("DES equal-area grid round-trips and pooling preserves masked gaps", () => {
  const { w, h, cell, measure, gridAt, skyAt } = coneCells;
  for (let x = 0; x < w; x += 7)
    for (let y = 0; y < h; y += 3) {
      const [ra, dec] = skyAt(x, y);
      expect(gridAt(ra, dec)).toEqual([x, y]);
    }
  const fields = [10, 15, 25, 30, 60, 0, 1].map((n) =>
    new Float64Array(w * h).fill(n),
  );
  const g = { fields, totals: [10, 15, 25, 30, 60] };
  for (const mode of ["raw", "weighted", "control"] as const) {
    expect(measure(g, 0, 0, 3, 4, mode).value).toBeCloseTo(1);
  }
  fields[6][cell(1, 2)] = 0.2;
  expect(measure(g, 1, 2, 2, 4, "weighted").value).toBeNull();
  expect(measure(g, 1, 2, 2, 4, "coverage").value).toBe(0.2);
  fields[3][cell(2, 2)] = 0;
  fields[4][cell(2, 2)] = 0;
  expect(measure(g, 2, 2, 2, 4, "raw").value).toBeNull();
});

import projections from "../reports/volume-references.json";
import { direction as equatorialRay } from "../src/atlas/space";
test("Astropy sky offsets, comoving coordinates and near/far HEALPix rays", () => {
  for (const row of projections) {
    const { yaw, pitch, ra, dec, right, up, depth, radius } = row;
    const p = render3d.project(
      { ...render3d.home, yaw, pitch, radius },
      { ...row, id: "test" },
    );
    expect(Math.abs(survey3d.radiusFor(row.z) - radius)).toBeLessThan(0.001);
    expect((p.x - render3d.mid) / render3d.extent).toBeCloseTo(right, 4);
    expect((render3d.mid - p.y) / render3d.extent).toBeCloseTo(up, 4);
    expect(p.depth).toBeCloseTo(depth, 4);
    expect(survey3d.skyLookup(equatorialRay(ra, dec)).index).toBe(row.pixel);
    const back = survey3d.backRay(right, up, survey3d.basis(yaw, pitch))!;
    expect(survey3d.skyLookup(back).index).toBe(row.back);
  }
});
