import { z } from "zod";
const str = z.string().trim().min(1);
const publisher = z.url().refine((value) => {
  const u = new URL(value);
  return (
    u.protocol === "https:" &&
    !u.username &&
    !u.password &&
    [
      "images-assets.nasa.gov",
      "science.nasa.gov",
      "images.nasa.gov",
      "www.jpl.nasa.gov",
    ].includes(u.host)
  );
}, "Unreviewed source");
function validDate(value: string, precision?: string) {
  const patterns = {
    year: /^\d{4}$/,
    month: /^\d{4}-(0[1-9]|1[012])$/,
    day: /^\d{4}-\d{2}-\d{2}$/,
    instant: /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z?$/,
  };
  const key =
    precision ?? Object.entries(patterns).find(([, p]) => p.test(value))?.[0];
  if (!key || !patterns[key as keyof typeof patterns].test(value)) return false;
  if (key === "year" || key === "month") return true;
  const date = new Date(value.slice(0, 10) + "T00:00:00Z");
  return (
    Number.isFinite(Date.parse(value)) &&
    Number.isFinite(date.getTime()) &&
    date.toISOString().slice(0, 10) === value.slice(0, 10)
  );
}
export const frame = z.object({
  id: str,
  targetNaifId: z.number().int(),
  kind: z.enum(["frame", "mosaic"]),
  mission: str.nullable(),
  instrument: str.nullable(),
  productId: str,
  publisherPage: publisher,
  downloadUrl: publisher,
  capture: z
    .object({
      start: str,
      end: str,
      precision: z.enum(["year", "month", "day", "instant"]),
      scale: str,
    })
    .refine(
      (x) =>
        validDate(x.start, x.precision) &&
        validDate(x.end, x.precision) &&
        x.start <= x.end,
      "Invalid capture interval",
    )
    .nullable(),
  published: str.refine((s) => validDate(s)).nullable(),
  checkedUtc: z.iso.datetime(),
  treatment: z
    .array(
      z.enum([
        "raw",
        "natural-approx",
        "enhanced",
        "false-color",
        "radar",
        "illustrative",
        "unknown",
      ]),
    )
    .min(1),
  filters: z.array(str),
  credit: str,
  rights: z.enum(["local-use-reviewed", "redistribution-reviewed"]),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  dimensionsPx: z.tuple([
    z.number().int().positive(),
    z.number().int().positive(),
  ]),
  geometryRef: str.nullable(),
  projectionRef: z.null(),
  parentIds: z.array(str),
  processingRecipe: z.array(str),
});
export type Frame = z.infer<typeof frame>;
export function rank(items: Frame[], published = false) {
  const date = (x: Frame) => (published ? x.published : x.capture?.end) ?? "";
  const seen = new Map<string, Frame>();
  const out: Frame[] = [];
  const sorted = [...items].sort(
    (a, b) =>
      date(b).localeCompare(date(a)) ||
      b.dimensionsPx[0] * b.dimensionsPx[1] -
        a.dimensionsPx[0] * a.dimensionsPx[1] ||
      a.id.localeCompare(b.id),
  );
  for (const x of sorted) {
    const existing = seen.get(x.sha256) ?? seen.get(x.productId);
    if (existing) {
      const credits = new Set([...existing.credit.split(" · "), x.credit]);
      existing.credit = [...credits].join(" · ");
      if (!existing.capture && x.capture) existing.capture = x.capture;
      if (!existing.published && x.published) existing.published = x.published;
      seen.set(x.sha256, existing);
      seen.set(x.productId, existing);
    } else {
      const item = { ...x };
      out.push(item);
      seen.set(x.sha256, item);
      seen.set(x.productId, item);
    }
  }
  return out;
}
