import { createHash } from "node:crypto";
import sharp from "sharp";
import type { Frame } from "../../src/catalog";
export async function get(url: string, n = 0): Promise<Response> {
  const u = new URL(url.replace(/^http:/, "https:"));
  if (
    ![
      "images-api.nasa.gov",
      "images-assets.nasa.gov",
      "science.nasa.gov",
    ].includes(u.host) ||
    u.protocol !== "https:" ||
    n > 4
  )
    throw Error("Unreviewed host or redirect limit");
  for (let i = 0; ; i++) {
    try {
      const r = await fetch(u, {
        redirect: "manual",
        signal: AbortSignal.timeout(20000),
      });
      if (r.status >= 300 && r.status < 400)
        return get(new URL(r.headers.get("location")!, u).href, n + 1);
      if (r.ok) return r;
      if (r.status === 429) {
        const delay = Number(r.headers.get("retry-after") || 1);
        if (delay > 30 || !Number.isFinite(delay)) throw Error("Retry later");
        await new Promise((f) => setTimeout(f, delay * 1000));
      }
      throw Error("HTTP " + r.status);
    } catch (e) {
      if (i >= 2 || String(e).includes("Retry later")) throw e;
      await new Promise((f) =>
        setTimeout(f, 500 * 2 ** i + Math.random() * 500),
      );
    }
  }
}
export async function validate(x: Frame, b: Buffer) {
  if (createHash("sha256").update(b).digest("hex") !== x.sha256)
    throw Error("Checksum mismatch");
  const info = await sharp(b, { failOn: "warning" }).stats();
  const { width, height, format } = await sharp(b).metadata();
  if (
    format !== "jpeg" ||
    !info ||
    width !== x.dimensionsPx[0] ||
    height !== x.dimensionsPx[1]
  )
    throw Error("Invalid dimensions");
}
