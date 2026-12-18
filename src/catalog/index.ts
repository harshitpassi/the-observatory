import { z } from "zod";
const str = z.string().trim().min(1);
export const frame = z.object({
  id: str,
  targetNaifId: z.number().int(),
  kind: z.literal("frame"),
  mission: str.nullable(),
  instrument: str.nullable(),
  productId: str,
  publisherPage: z.url(),
  downloadUrl: z.url(),
  capture: z
    .object({
      start: str,
      end: str,
      precision: z.enum(["year", "month", "day", "instant"]),
      scale: str,
    })
    .nullable(),
  published: str.nullable(),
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
  const seen = new Set<string>();
  return [...items]
    .sort(
      (a, b) =>
        date(b).localeCompare(date(a)) ||
        b.dimensionsPx[0] * b.dimensionsPx[1] -
          a.dimensionsPx[0] * a.dimensionsPx[1] ||
        a.id.localeCompare(b.id),
    )
    .filter((x) => {
      if (seen.has(x.sha256) || seen.has(x.productId)) return false;
      seen.add(x.sha256);
      seen.add(x.productId);
      return true;
    });
}
