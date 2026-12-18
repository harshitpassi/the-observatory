"""Cross-check each catalog direction against native FITS via Astropy HEALPix."""

import json
from pathlib import Path
import numpy as np
from astropy.io import fits
from astropy.coordinates import SkyCoord
import astropy.units as u
from astropy_healpix import HEALPix

root = Path(".originals/clusters")
pub = Path("public/cache")


def report(name):
    return json.loads(Path("reports/" + name + ".json").read_text())


data = json.loads((pub / (report("clusters")["sha256"] + ".json")).read_text())
rows = data["x"] + data["p"]
c = SkyCoord(
    [r["ra"] for r in rows] * u.deg, [r["dec"] for r in rows] * u.deg, frame="icrs"
).galactic
idx = HEALPix(nside=2048, order="nested").lonlat_to_healpix(c.l, c.b)
ring = HEALPix(nside=2048, order="ring").lonlat_to_healpix(c.l, c.b)


def raw(name):
    return fits.getdata(root / (name + ".fits"), memmap=True)


mask = raw("masks")[idx]
a = raw("milca")[ring]
b = raw("nilc")[ring]
valid = (mask["M1"] >= 0.999) & (mask["M5"] == 1) & (b["MASK"] == 1)


def check(name, v, w, valid):
    hashes = report(name)["tiles"]
    for key in np.unique(idx >> 18):
        rows = idx >> 18 == key
        i = idx[rows] % 262144
        path = pub / "planck" / (hashes[key] + ".bin")
        t = np.memmap(path, dtype="<f4", mode="r", shape=(2, 262144))
        for layer, arr in enumerate([v, w]):
            np.testing.assert_array_equal(
                t[layer, i], np.where(valid[rows], arr[rows], np.nan)
            )
    print(name, len(idx), "centers verified,", int(valid.sum()), "accepted")


check("sz", a["FULL"], b["FULL"], valid)
v = raw("RASS_1_2048").field(0).ravel()[idx]
w = raw("RASS_EXP_1_2048").field(0).ravel()[idx]
check("rass", v, w, (v >= 0) & (w > 0) & np.isfinite(v) & np.isfinite(w))
