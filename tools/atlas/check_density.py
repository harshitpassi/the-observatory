"""Independent validation of named centers and the browser's rotating map."""

from pathlib import Path
import subprocess, json
from astropy.coordinates import SkyCoord
from astropy.cosmology import FlatLambdaCDM
import astropy.units as u
import numpy as np
from scipy.ndimage import gaussian_filter
from scipy.spatial.transform import Rotation


def read(name, key):
    meta = json.loads(Path("reports/" + name + ".json").read_text())
    return json.loads(Path("public/cache/" + meta[key] + ".json").read_text())


result = json.loads(
    subprocess.check_output(
        ["node", "--import", "tsx", "tools/atlas/density-reference.mjs"]
    )
)
model = FlatLambdaCDM(H0=100, Om0=0.315)


def center(key, coord, z):
    p = coord.icrs.cartesian.xyz.value * model.comoving_distance(z).value
    np.testing.assert_allclose(p, [result[key][k] for k in "xyz"], atol=1.0e-7, rtol=0)
    return p


origin = center(
    "bootes",
    SkyCoord("14h50m00s", "+46d", frame="fk4", equinox="B1950"),
    15500 / 299792.458,
)
far = center("eridanus", SkyCoord(209 * u.deg, -57 * u.deg, frame="galactic"), 0.22)
data = read("vast", "catalog")
assert np.linalg.norm(far) - 270 > data["bounds"][1]
mask = np.array(list(data["mask"])).reshape(360, 180) == "1"
i, j = np.where(mask)
k = j - 90
centers = SkyCoord((i + 0.5) * u.deg, (k + 0.5 * np.sign(k)) * u.deg)
seps = centers.separation(SkyCoord(209 * u.deg, -57 * u.deg, frame="galactic")).deg
bound = np.min(seps - np.where(k == 0, 1.5, 1))
np.testing.assert_allclose(result["gap"], bound, atol=1e-7, rtol=0)
np.testing.assert_allclose(
    result["distances"],
    model.comoving_distance([0.19, 0.22, 0.25]).value,
    atol=1e-7,
    rtol=0,
)
assert bound > np.degrees(np.arcsin(270 / result["distances"][0]))
print("Eridanus minimum angular gap bound", bound)
rows = np.array(read("tracers", "sha256")["rows"])
p = rows[rows[:, 10] == 1, 7:10]
r = np.linalg.norm(p - origin, axis=1)
counts = np.histogram(r, bins=np.arange(13) * 31 / 4)[0]
np.testing.assert_array_equal(counts, [b["count"] for b in result["bins"]])
assert counts[:4].sum() == 246
# Sum the shell volumes by integer declination strip, including signed truncation.
solid = sum(
    mask[:, int(d + 0.5) + 90].sum()
    * np.pi
    / 180
    * (np.sin(np.deg2rad(d + 1)) - np.sin(np.deg2rad(d)))
    for d in range(-90, 90)
)
volume = solid * data["bounds"][1] ** 3 / 3
np.testing.assert_allclose(volume, result["volume"], rtol=1e-10)


def covered(x):
    d = np.linalg.norm(x, axis=-1)
    ra = np.degrees(np.arctan2(x[..., 1], x[..., 0])) % 360
    dec = np.degrees(np.arctan2(x[..., 2], np.linalg.norm(x[..., :2], axis=-1)))
    return (
        (d > 0) & (d <= data["bounds"][1]) & mask[ra.astype(int), dec.astype(int) + 90]
    )


for check in result["checks"]:
    s = check["s"]
    rot = Rotation.from_euler("y", s["angle"], degrees=True)
    xyz = rot.apply(p - origin)
    depth, h, off = s["depth"], s["cell"], s["offset"]
    slab = xyz[np.abs(xyz[:, 2] - off) <= depth / 2]
    sd = s["sigma"] / h
    pad = int(np.ceil(3 * sd))
    edges = (np.arange(-120 - pad, 122 + pad) - 0.5) * h
    image = np.histogram2d(slab[:, 0], -slab[:, 1], bins=(edges, edges))[0]
    assert image[pad:-pad, pad:-pad].sum() == check["total"]
    raw = gaussian_filter(image, sd, radius=pad) / (len(p) / volume * depth * h * h)
    for test in check["samples"]:
        x, y = test["v"], test["u"]
        np.testing.assert_allclose(
            raw[120 + pad + x, 120 + pad + y], test["raw"], atol=1e-8
        )
        assert covered(rot.inv().apply([x * h, -y * h, off]) + origin) == test["inside"]
        a, b, c = np.meshgrid(
            np.arange(-pad, pad + 1),
            np.arange(-pad, pad + 1),
            np.arange(1 - depth / 2, depth / 2, 2),
            indexing="ij",
        )
        pts = np.column_stack(
            [(a.ravel() + x) * h, -(b.ravel() + y) * h, c.ravel() + off]
        )
        weights = np.exp(-0.5 * (a * a + b * b) / sd**2).ravel()
        support = np.average(covered(rot.inv().apply(pts) + origin), weights=weights)
        np.testing.assert_allclose(support, test["support"], atol=1e-8)
        if support < 0.5 or not test["inside"]:
            assert test["corrected"] is None
        else:
            np.testing.assert_allclose(
                test["corrected"], test["raw"] / support, atol=1e-8
            )
    print(s["angle"], s["sigma"], check["total"], check["samples"][0]["corrected"])
print(
    "Verified both historical directions, 12 shells, 5 slab counts and 40 independently weighted map samples"
)
