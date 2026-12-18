"""Audit lens bundles against native HST, CATS maps and the publisher's table."""

from pathlib import Path
import hashlib, json, base64, re
import numpy as np
from astropy.io import fits
from astropy.wcs import WCS
from astropy.cosmology import FlatLambdaCDM
from scipy.interpolate import RegularGridInterpolator
from PIL import Image

root = Path(".originals/lens")
meta = json.loads(Path("reports/lens.json").read_text())


def product(key, ext="json"):
    p = Path("public/cache") / (key + "." + ext)
    assert hashlib.sha256(p.read_bytes()).hexdigest() == key
    return json.loads(p.read_bytes()) if ext == "json" else Image.open(p)


data = product(meta["key"])
rows = data["rows"]
assert product(data["image"], "jpg").size == (5350, 6150)
assert product(data["depth"], "png").size == (1070, 1230)
lines = next(root.glob("*mrt.txt")).read_text().splitlines()
records = [
    line.split()
    for line in lines
    if re.match(r"^[\w.]+[a-eABC]\s+(?:[ds*]\s+)?3\.\d{6} ", line)
]
assert len(records) == len(rows) == 149
for cols, r in zip(records, rows):
    if cols[1] in ("d", "s", "*"):
        assert cols.pop(1) == r["flag"]
    assert cols[0] == r["id"] and re.sub(r"[abcdeABC]$", "", cols[0]) == r["source"]
    assert [float(cols[1]), float(cols[2]), int(cols[3])] == [
        r["ra"],
        r["dec"],
        r["qp"],
    ]
    assert cols[-1] == r["region"]
    if len(cols) == 7:
        assert (float(cols[4]), int(cols[5])) == (r["z"], r["qf"])
    else:
        assert len(cols) == 5 and r["z"] is None and r["qf"] is None


def col(key):
    return np.array([r[key] for r in rows])


def plane(key):
    p = next(root.glob("*" + key + ".fits"))
    return fits.getdata(p), WCS(fits.getheader(p))


lon, lat = col("ra"), col("dec")
for i, band in enumerate(["f160w", "f814w", "f606w"]):
    a, w = plane(band + "_v1.0_wht")
    x, y = w.world_to_pixel_values(lon, lat)
    np.testing.assert_array_equal(
        a[np.rint(y).astype(int), np.rint(x).astype(int)], col("weights")[:, i]
    )
    if i == 1:
        ref = w
        np.testing.assert_allclose(x + 0.5, col("x"), atol=1e-7, rtol=0)
        np.testing.assert_allclose(6149.5 - y, col("y"), atol=1e-7, rtol=0)
grid = np.frombuffer(base64.b64decode(product(data["model"]["key"])), "<f4").reshape(
    984, 856, 2
)
y, x = np.mgrid[:984, :856]
ra, dec = ref.pixel_to_world_values((x + 0.5) * 6.25 - 0.5, 6149.5 - (y + 0.5) * 6.25)
for i, (name, key) in enumerate(
    [
        ("kappa", "kappa"),
        ("gamma", "gamma"),
        ("x-arcsec-deflect", "ax"),
        ("y-arcsec-deflect", "ay"),
    ]
):
    a, w = plane(name)
    interp = RegularGridInterpolator((np.arange(2000), np.arange(2000)), a)
    xx, yy = w.world_to_pixel_values(lon, lat)
    np.testing.assert_allclose(interp((yy, xx)), col(key), atol=1e-8, rtol=0)
    if i < 2:
        u, v = w.world_to_pixel_values(ra, dec)
        np.testing.assert_allclose(interp((v, u)), grid[:, :, i], rtol=1e-6, atol=1e-7)
cosmo = FlatLambdaCDM(H0=70, Om0=0.3)
z = np.array([r["z"] or 3 for r in rows])
ratio = (
    cosmo.angular_diameter_distance_z1z2(0.3072, z) / cosmo.angular_diameter_distance(z)
).value
sx, sy = w.pixel_to_world_values(
    xx - col("ax") * ratio / abs(w.pixel_scale_matrix[0, 0] * 3600),
    yy - col("ay") * ratio / abs(w.pixel_scale_matrix[1, 1] * 3600),
)
x, y = ref.world_to_pixel_values(sx, sy)
error = np.hypot(
    x + 0.5 - col("x") - ratio * col("dx"), 6149.5 - y - col("y") - ratio * col("dy")
)
assert error.max() < 0.001, error.max()
print(
    "149 IDs, flags, sky positions, 447 weight samples, 596 model samples and",
    grid.size,
    "map values verified. Maximum projection error (HST pixels)",
    error.max(),
)
