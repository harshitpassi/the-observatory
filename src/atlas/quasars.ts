import { direction, MPC } from "./space";
import metadata from "../../reports/quasars.json";
export type Quasar = [string, number, number, number];
// Composite Simpson rule, flat LCDM matched to the nearby redshift layers.
export function distanceAt(z: number) {
  let d = 0,
    t = 0;
  const step = z / 128;
  for (let i = 0; i <= 128; i++) {
    const a = 1 + i * step,
      f =
        (i === 0 || i === 128 ? 1 : i % 2 ? 4 : 2) /
        Math.sqrt(0.3 * a ** 3 + 0.7);
    d += f;
    t += f / a;
  }
  return {
    mpc: (((d * step) / 3) * 299792.458) / 70,
    gyr: ((t * step) / 3) * (3.085677581491367e19 / 70 / 31557600 / 1e9),
  };
}
export function positions(rows: Quasar[]) {
  return rows.map(([id, ra, dec, z]) => {
    const { mpc, gyr } = distanceAt(z);
    return {
      id,
      ra,
      dec,
      z,
      gyr,
      p: direction(ra, dec).multiplyScalar(mpc * MPC),
    };
  });
}
export async function loadQuasars(signal: AbortSignal) {
  const r = await fetch("/cache/quasars.json", { signal });
  if (!r.ok) throw Error("Quasar catalog unavailable");
  const bytes = await r.arrayBuffer();
  const digest = Array.from(
    new Uint8Array(await crypto.subtle.digest("SHA-256", bytes)),
    (b) => b.toString(16).padStart(2, "0"),
  ).join("");
  if (digest !== metadata.sha256) throw Error("Quasar catalog checksum");
  return positions(JSON.parse(new TextDecoder().decode(bytes)));
}
