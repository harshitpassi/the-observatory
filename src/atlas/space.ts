import { bootes } from "./namedVoids";
import { coldSpot } from "../sky/profile";
import { Vector3 as V, Matrix3 } from "three";
import bodies from "../../data/curated/solar.json";
export const LY = 9460730472580.8,
  PC = 3.261563777,
  MPC = PC * 1e6,
  AU = 149597870.7 / LY;
const rad = Math.PI / 180;
export function direction(ra: number, dec: number) {
  const x = ra * rad,
    y = dec * rad;
  return new V(
    Math.cos(x) * Math.cos(y),
    Math.sin(x) * Math.cos(y),
    Math.sin(y),
  );
}
// Galactic basis directions (0°,0°), (90°,0°), (0°,90°) in ICRS, including
// the FK5–ICRS frame bias. Pinned to Astropy 6.0.1 SkyCoord.galactic → icrs.
const galactic = new Matrix3()
  .set(
    -0.054875657712592174,
    -0.873437051955616,
    -0.48383507361671574,
    0.49410943719272665,
    -0.4448297212232957,
    0.7469821839866677,
    -0.8676661375596585,
    -0.19807633727300056,
    0.45598381368730206,
  )
  .transpose();
export function gal(l: number, b: number) {
  return direction(l, b).applyMatrix3(galactic);
}
// Flat cosmology. Radial comoving distance by midpoint integration.
export function comoving(z: number) {
  let sum = 0;
  for (let i = 0; i < 64; i++)
    sum += 1 / Math.sqrt(0.3 * (1 + (z * (i + 0.5)) / 64) ** 3 + 0.7);
  return (((MPC * 299792.458) / 70) * sum * z) / 64;
}
export type Row = [string, number, number, number, number];
export type Catalog = Record<
  "deep" | "hip" | "group" | "galaxies",
  { data: Row[]; credit: string; count: number }
>;
export type Mark = {
  name: string;
  pos: V;
  kind: string;
  note: string;
  url: string;
  span: number;
  radius?: number;
  redshift?: number;
  cluster?: boolean;
  desError?: number;
};
const solar = bodies.map((b) => ({
  ...b,
  pos: new V(...b.km).divideScalar(LY),
}));
export const sun = new V(),
  jupiter = solar.find((x) => x.id === 599)!.pos;
export const core = gal(0, 0).multiplyScalar(8200 * PC);
export const solarMarks: Mark[] = solar.map((b) => ({
  name: b.name,
  pos: b.pos,
  kind: "JPL Horizons · geometric center",
  url: b.url,
  span:
    b.id === 10
      ? 95 * AU
      : [301, 501, 502, 503, 504, 602, 606, 901].includes(b.id)
        ? 0.025 * AU
        : b.id === 599
          ? 0.06 * AU
          : Math.max(0.03 * AU, b.pos.length() * 0.7),
  note:
    "At the chapter epoch, " +
    (b.pos.length() / AU).toFixed(4) +
    " AU from the Sun. Symbols are enlarged for visibility.",
}));
export const features: Mark[] = [
  {
    name: "Milky Way",
    kind: "Illustrative disk",
    pos: core,
    span: 167000,
    note: "A schematic stellar disk shows our off-center viewpoint. The spiral arms are illustrative. The nearby star layer uses measured Hipparcos parallaxes.",
    url: "https://science.nasa.gov/photojournal/amazing-andromeda-galaxy/",
  },
  {
    name: "Laniakea",
    kind: "Supercluster · local region",
    pos: sun,
    span: 275 * MPC,
    note: "The Milky Way belongs to this basin of galaxy flows. Its boundary depends on reconstructed motions. This view is centered on our home galaxy and shows redshift positions, without drawing a speculative boundary.",
    url: "https://arxiv.org/abs/1409.0880",
  },
  {
    name: "Shapley",
    kind: "Supercluster · A3558 anchor",
    pos: direction(201.9871, -31.49556).multiplyScalar(
      comoving(14307 / 299792.458),
    ),
    span: 235 * MPC,
    note: "A concentration of clusters surrounds Abell 3558. Its central recession velocity is about 14,307 km/s. Rotate the survey to see how neighboring galaxies trace walls.",
    url: "https://www.aanda.org/articles/aa/pdf/2006/07/aa2838-05.pdf",
  },
  {
    name: "Boötes Void",
    kind: "Underdensity · historical fit",
    pos: direction(bootes.ra, bootes.dec).multiplyScalar(
      comoving(15500 / 299792.458),
    ),
    span: 210 * MPC,
    radius: (31 / 0.7) * MPC,
    note: "The outline shows the approximate historical spherical fit, rescaled to H₀ = 70. Galaxies can still live inside a void. The historical B1950 center has been converted to ICRS.",
    url: "https://articles.adsabs.harvard.edu/pdf/1987ApJ...314..493K",
  },
  {
    name: "Eridanus",
    kind: "Supervoid · model",
    pos: gal(coldSpot.lon, coldSpot.lat).multiplyScalar(comoving(0.22)),
    span: 2650 * MPC,
    radius: (220 / 0.7) * MPC,
    note: "One published fit places a broad underdensity at z ≈ 0.22 with radius 220 ± 50 h⁻¹ Mpc. The outline is a model. The nearby survey cannot establish its boundary. Later studies find a more complex profile.",
    url: "https://arxiv.org/abs/1405.1566",
  },
];
export const stops = [
  ["Europa", 0.035 * AU],
  ["Solar system", 108 * AU],
  ["Nearby stars", 420],
  ["Milky Way", 170000],
  ["Local Group", 9e6],
  ["Laniakea", 275 * MPC],
  ["Cosmic web", 850 * MPC],
  ["Supervoids", 2650 * MPC],
  ["Quasars", 28500 * MPC],
] as const;
export const minLog = Math.log10(0.012 * AU),
  maxLog = Math.log10(33000 * MPC);
export function format(ly: number) {
  if (ly < 0.00001) return Math.round(ly * LY).toLocaleString() + " km";
  if (ly < 0.12) return +(ly / AU).toPrecision(3) + " AU";
  if (ly >= 1e9) return +(ly / 1e9).toPrecision(3) + " billion ly";
  if (ly >= 1e6) return +(ly / 1e6).toPrecision(3) + " million ly";
  return +ly.toPrecision(3) + " ly";
}
export function centerFor(log: number) {
  const weight = Math.max(0, Math.min(1, (log - Math.log10(AU * 8)) / 0.97));
  return jupiter.clone().multiplyScalar(1 - weight);
}
export function nearby(data: Catalog): Mark[] {
  return data.group.data.map(([name, a, b, d]) => ({
    name,
    pos: direction(a, b).multiplyScalar(d * 1000 * PC),
    span: Math.max(120000, d * 1000 * PC * 0.45),
    kind: "Nearby galaxy catalog",
    note:
      "Heliocentric distance " +
      d.toLocaleString() +
      " kpc in McConnachie (2012). Some catalog entries are candidate systems.",
    url: "https://cdsarc.cds.unistra.fr/viz-bin/cat/J/AJ/144/4",
  }));
}
