// Flat FLRW background. Massless neutrino approximation, no curvature.
// Tcmb=2.7255 K and Neff=3.046 give the radiation density below.
export const lastScattering = 1089.92;
export const hubbleMpc = 299792.458 / 67.4;
const hubbleGyr = 3.085677581491367e19 / 67.4 / 31557600 / 1e9;
const radiation = 9.209605450976796e-5,
  matter = 0.315,
  vacuum = 1 - radiation - matter;
// u = sqrt(a) removes the early-time singularity. Integrate conformal
// distance and proper cosmic time from the Big Bang to the emission epoch.
function integral(end: number) {
  let d = 0,
    t = 0;
  const h = end / 4096;
  for (let i = 0; i <= 4096; i++) {
    const u = i * h,
      a = u * u;
    const f =
      ((i === 0 || i === 4096 ? 1 : i % 2 ? 4 : 2) * 2 * u) /
      Math.sqrt(radiation + matter * a + vacuum * a ** 4);
    d += f;
    t += a * f;
  }
  return {
    distance: ((d * h) / 3) * hubbleMpc,
    age: ((t * h) / 3) * hubbleGyr,
  };
}
export const today = integral(1);
export function epoch(z: number) {
  if (!Number.isFinite(z) || z < 0) throw RangeError("Invalid redshift");
  const at = integral(1 / Math.sqrt(1 + z)),
    comoving = today.distance - at.distance;
  return {
    comoving,
    age: at.age,
    lookback: today.age - at.age,
    angular: comoving / (1 + z),
    luminosity: comoving * (1 + z),
  };
}
export const cmb = epoch(lastScattering);

// Tabulate the same radial integral for the thousands of DR16Q points.
// Simpson panels in z with linear interpolation within each 0.001-wide bin.
function radialGrid() {
  const values = new Float64Array(7001);
  const f = (z: number) =>
    hubbleMpc /
    Math.sqrt(radiation * (1 + z) ** 4 + matter * (1 + z) ** 3 + vacuum);
  for (let i = 1; i < values.length; i++)
    values[i] =
      values[i - 1] +
      (f((i - 1) / 1000) + 4 * f((i - 0.5) / 1000) + f(i / 1000)) / 6000;
  return values;
}
const grid = radialGrid();
export function surveyRadius(z: number) {
  if (!Number.isFinite(z) || z < 0 || z > 7)
    throw RangeError("Outside DR16Q grid");
  const i = Math.min(6999, Math.floor(z * 1000));
  return grid[i] + (grid[i + 1] - grid[i]) * (z * 1000 - i);
}

// Invert distance in log(1+z) only where the microwave sky is transparent.
export function emissionAtRadius(radius: number) {
  if (!Number.isFinite(radius) || radius < 0)
    throw RangeError("Invalid distance");
  if (radius > cmb.comoving) return null;
  let lo = 0,
    hi = Math.log1p(lastScattering);
  for (let i = 0; i < 30; i++) {
    const mid = (lo + hi) / 2;
    if (epoch(Math.expm1(mid)).comoving < radius) lo = mid;
    else hi = mid;
  }
  const z = radius === 0 ? 0 : Math.expm1(hi);
  return { z, ...epoch(z) };
}
