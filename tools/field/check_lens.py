"""Audit lens bundles against native HST, CATS maps and the publisher's table."""

from pathlib import Path
import hashlib, json, base64, re, gzip
from astropy.coordinates import SkyCoord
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
# Explicit frame conversion independent of the builder's high-level WCS pairing.
fk = SkyCoord(lon, lat, unit="deg", frame="icrs").fk5
y, x = np.mgrid[:984, :856]
ra, dec = ref.pixel_to_world_values((x + 0.5) * 6.25 - 0.5, 6149.5 - (y + 0.5) * 6.25)
sky = SkyCoord(ra, dec, unit="deg", frame="icrs").fk5
cosmo = FlatLambdaCDM(H0=70, Om0=0.3)
z = np.array([r["z"] or 3 for r in rows])
for model in ("model", "uncover"):
    table = rows if model == "model" else [r["uncover"] for r in rows]

    def sample(key):
        return np.array([r[key] for r in table])

    grid = np.frombuffer(base64.b64decode(product(data[model]["key"])), "<f4").reshape(
        984, 856, 2
    )
    for i, (name, key) in enumerate(
        [
            ("kappa", "kappa"),
            ("gamma", "gamma"),
            ("x-arcsec-deflect", "ax"),
            ("y-arcsec-deflect", "ay"),
        ]
    ):
        if model == "model":
            a, w = plane(name)
        else:
            path = next(Path(".originals/uncover").glob("*_" + name + ".fits.gz"))
            a, hdr = fits.getdata(path, header=True)
            w = WCS(hdr)
        interp = RegularGridInterpolator(tuple(np.arange(n) for n in a.shape), a)
        xx, yy = w.world_to_pixel_values(fk.ra.deg, fk.dec.deg)
        np.testing.assert_allclose(interp((yy, xx)), sample(key), atol=1e-7, rtol=0)
        if i < 2:
            u, v = w.world_to_pixel_values(sky.ra.deg, sky.dec.deg)
            np.testing.assert_allclose(
                interp((v, u)), grid[:, :, i], rtol=1e-6, atol=1e-7
            )
    ratio = (
        cosmo.angular_diameter_distance_z1z2(data[model]["zl"], z)
        / cosmo.angular_diameter_distance(z)
    ).value
    sx, sy = w.pixel_to_world_values(
        xx - sample("ax") * ratio / abs(w.pixel_scale_matrix[0, 0] * 3600),
        yy - sample("ay") * ratio / abs(w.pixel_scale_matrix[1, 1] * 3600),
    )
    projected = SkyCoord(sx, sy, unit="deg", frame="fk5", equinox="J2000").icrs
    X, Y = ref.world_to_pixel_values(projected.ra.deg, projected.dec.deg)
    error = np.hypot(
        X + 0.5 - col("x") - ratio * sample("dx"),
        6149.5 - Y - col("y") - ratio * sample("dy"),
    )
    assert error.max() < 0.001, error.max()
    print(
        model,
        "verified",
        grid.size,
        "map values, 596 samples, maximum projection error",
        error.max(),
        flush=True,
    )

webb = json.loads(Path("reports/uncover.json").read_text())
views = product(webb["key"])
assert set(views["weights"]) == set(col("id"))
assert product(views["image"], "jpg").size == (5350, 6150)
depth = np.asarray(product(views["depth"], "png"))
assert depth.shape == (1230, 1070, 3)
for i, band in enumerate(views["bands"]):
    path = next(
        Path(".originals/uncover").glob("*" + band["name"].lower() + "*wht.fits.gz")
    )
    with gzip.open(path) as f:
        hdr = fits.Header.fromfile(f)
        frame = WCS(hdr)
        start = f.tell()
        # Check entire 5x5 output cells enclosing every marker against native weights.
        X, Y = frame.world_to_pixel_values(lon, lat)
        cx, cy = (col("x") // 5).astype(int), (col("y") // 5).astype(int)
        j, k = np.mgrid[:5, :5]
        rx, ry = ref.pixel_to_world_values(
            (cx[:, None, None] * 5 + k).ravel(),
            (6149 - cy[:, None, None] * 5 - j).ravel(),
        )
        a, b = frame.world_to_pixel_values(rx, ry)
        ix = np.rint(np.r_[X, a]).astype(int)
        iy = np.rint(np.r_[Y, b]).astype(int)
        # Match the image builder's float32 native coordinate grid except at ties.
        values = np.empty(len(ix))
        for row in np.unique(iy):
            f.seek(start + int(row) * hdr["NAXIS1"] * 4)
            line = np.frombuffer(f.read(hdr["NAXIS1"] * 4), ">f4")
            values[iy == row] = line[ix[iy == row]]
    np.testing.assert_array_equal(
        values[:149], [views["weights"][r["id"]][i] for r in rows]
    )
    expected = np.clip(
        values[149:].reshape(-1, 25).mean(axis=1) * 128 / band["median"], 0, 255
    )
    np.testing.assert_allclose(depth[cy, cx, i], expected, rtol=0, atol=1.01)
    print(band["name"], "149 weight samples and 149 image cells checked", flush=True)
