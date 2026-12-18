import { PC } from "../atlas/space";
import { epoch, lastScattering } from "./cosmology";
// Radial null geodesic ending here today, in a spatially flat FLRW model.
// The remaining comoving path is chi(z). Proper distance at that time is a*chi.
// The source follows the Hubble flow, neglecting peculiar motion and lensing.
export function pathAt(z: number, emissionZ: number) {
  if (
    !Number.isFinite(z) ||
    !Number.isFinite(emissionZ) ||
    z < 0 ||
    z > emissionZ ||
    emissionZ > lastScattering
  )
    throw RangeError("Outside the selected photon path");
  const end = epoch(emissionZ),
    at = epoch(z),
    factor = PC / 1000 / (1 + z);
  return {
    z,
    age: at.age,
    photon: at.comoving * factor,
    source: end.comoving * factor,
    stretch: (1 + emissionZ) / (1 + z),
  };
}
export function lightPath(emissionZ: number) {
  const n = 320;
  return Array.from({ length: n + 1 }, (_, i) =>
    pathAt(
      i === 0 ? emissionZ : Math.expm1(Math.log1p(emissionZ) * (1 - i / n)),
      emissionZ,
    ),
  );
}
