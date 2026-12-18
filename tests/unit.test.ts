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
