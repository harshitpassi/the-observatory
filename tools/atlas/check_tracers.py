"""Independent native NSA coordinate checks and Sobol shell integration."""

from pathlib import Path
import json, subprocess
import numpy as np
from scipy.stats import qmc
from astropy.io import fits
from astropy.cosmology import FlatLambdaCDM
from astropy.coordinates import SkyCoord
import astropy.units as u


def load(report, key):
    meta = json.loads(Path("reports/" + report + ".json").read_text())
    return json.loads(Path("public/cache/" + meta[key] + ".json").read_text())


data = load("vast", "catalog")
rows = np.array(load("tracers", "sha256")["rows"])
native = fits.getdata(".originals/vast/nsa.fits", 1, memmap=True)
lookup = {int(v): i for i, v in enumerate(native["NSAID"])}
ix = [lookup[int(k)] for k in rows[:, 0]]
for col, name in enumerate(["RA", "DEC", "Z"], 4):
    np.testing.assert_array_equal(rows[:, col], native[name][ix])
dist = FlatLambdaCDM(H0=100, Om0=0.315).comoving_distance(rows[:, 6])
p = SkyCoord(
    ra=rows[:, 4] * u.deg, dec=rows[:, 5] * u.deg, distance=dist
).cartesian.xyz.value.T
np.testing.assert_allclose(rows[:, 7:10], p, rtol=0, atol=1e-8)
mask = np.array(list(data["mask"])).reshape(360, 180) == "1"


def covered(p):
    c = SkyCoord(
        x=p[:, 0], y=p[:, 1], z=p[:, 2], representation_type="cartesian"
    ).spherical
    return mask[c.lon.deg.astype(int), np.trunc(c.lat.deg).astype(int) + 90] & (
        c.distance.value <= data["bounds"][1]
    )


good = covered(p)
np.testing.assert_array_equal(good, rows[:, 10])
print(len(rows), "positions and mask flags matched. Inside:", good.sum())
results = json.loads(
    subprocess.check_output(
        ["node", "--import", "tsx", "tools/atlas/profile-reference.mjs"]
    )
)
for result in results:
    method, index, bins = result["method"], result["index"], result["bins"]
    v = data[method][index]
    center = np.array([v[k] for k in "xyz"])
    radii = np.linalg.norm(p[good] - center, axis=1) / v["re"]
    counts = np.histogram(radii, bins=np.arange(13) / 4)[0]
    a, b, c = qmc.Sobol(3, seed=392).random_base2(16).T
    t = 2 * np.pi * a
    z = 2 * b - 1
    unit = np.column_stack(
        [np.sqrt(1 - z * z) * np.cos(t), np.sqrt(1 - z * z) * np.sin(t), z]
    )
    fractions = []
    for i in range(12):
        radius = v["re"] / 4 * np.cbrt(i**3 + c * ((i + 1) ** 3 - i**3))
        fractions.append(float(covered(center + radius[:, None] * unit).mean()))
    np.testing.assert_array_equal(counts, [b["count"] for b in bins])
    error = np.max(np.abs(np.array(fractions) - [b["fraction"] for b in bins]))
    assert error < 0.025, error
    print(
        method,
        index,
        counts.tolist(),
        "maximum coverage difference",
        round(float(error), 5),
    )
