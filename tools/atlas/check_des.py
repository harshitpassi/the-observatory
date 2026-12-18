"""Independent audit using Astropy spherical offsets and astropy-healpix 1.0.3."""

import healpy as hp
import hashlib
import json
from pathlib import Path
import numpy as np
from astropy.io import fits
from astropy.coordinates import SkyCoord
from astropy_healpix import HEALPix
import astropy.units as u

meta = json.loads(Path("reports/des.json").read_text())
blob = Path("public/cache/" + meta["sha256"] + ".json").read_bytes()
assert hashlib.sha256(blob).hexdigest() == meta["sha256"]
data = json.loads(blob)
origin = SkyCoord(l=209 * u.deg, b=-57 * u.deg, frame="galactic").icrs
grid = HEALPix(nside=4096, order="ring")
paths = [Path(".originals/des") / name for name in meta["sources"]]
mask = next(p for p in paths if "mask" in p.name)


def offsets(ra, dec):
    sky = SkyCoord(ra, dec, unit=u.deg)
    theta = origin.separation(sky)
    phi = origin.position_angle(sky).rad
    r = np.rad2deg(2 * np.sin(theta.rad / 2))
    x = np.floor(20 - r * np.sin(phi)).astype(int)
    y = np.floor(20 - r * np.cos(phi)).astype(int)
    return np.digitize(theta.deg, [2, 5, 10, 15, 20, 30], right=True), np.where(
        (x >= 0) & (y >= 0) & (x < 40) & (y < 40), 40 * y + x, 1600
    )


area = np.zeros(7)
cells = np.zeros(1601)
footprint = np.zeros(12 * 4096**2, bool)
with fits.open(mask) as hd:
    t = hd[1].data
    maskPixels = t["HPIX"].astype(np.int64)
    assert (np.diff(maskPixels) > 0).all()
    for start in range(0, len(t), 300000):
        rows = t[start : start + 300000]
        ids = rows["HPIX"].astype(np.int64)
        frac = rows["FRACGOOD"].astype(float)
        footprint[ids] = frac > 0
        ra, dec = grid.healpix_to_lonlat(ids)
        zone, pixel = offsets(ra.deg, dec.deg)
        weight = frac * grid.pixel_area.to_value(u.deg**2)
        np.add.at(area, zone, weight)
        np.add.at(cells, pixel, weight)
np.testing.assert_allclose(area, data["area"], rtol=0, atol=1e-6)
np.testing.assert_allclose(cells[:-1], data["pixels"], rtol=0, atol=1e-6)
print("Area and all 1,600 map cells verified", area, flush=True)

summary = {k: np.zeros((7, 30)) for k in data["summary"]}
counts = np.zeros((30, 1601))
weighted = counts.copy()
draws = np.zeros((4, 7, 30))
objects = []
for path in paths:
    if path == mask:
        continue
    with fits.open(path) as hd:
        t = hd[1].data
        for start in range(0, len(t), 300000):
            sub = t[start : start + 300000]
            a = sub[sub["weight"] > 0]
            ra, dec = a["ra"], a["dec"]
            maskids = grid.lonlat_to_healpix(ra * u.deg, dec * u.deg)
            assert footprint[maskids].all(), int((~footprint[maskids]).sum())
            zone, pixel = offsets(ra, dec)
            z = a["zredmagic"].astype(float)
            band = np.ceil(z * 40).astype(int) - 7
            w = a["weight"].astype(float)
            np.add.at(counts, (band, pixel), 1)
            np.add.at(weighted, (band, pixel), w)
            for k, v in zip(["count", "sum", "squares"], [1, w, w**2]):
                np.add.at(summary[k], (zone, band), v)
            for i in range(4):
                sample = a["zredmagic_samp_" + str(i)].astype(float)
                keep = (
                    (sample > 0.15)
                    & (sample <= 0.90)
                    & ((z <= 0.65) == (sample <= 0.65))
                )
                np.add.at(
                    draws[i],
                    (zone[keep], np.ceil(sample[keep] * 40).astype(int) - 7),
                    w[keep],
                )
            objects.append(
                np.column_stack(
                    [
                        a[k][zone < 2]
                        for k in [
                            "coadd_object_id",
                            "ra",
                            "dec",
                            "zredmagic",
                            "zredmagic_e",
                            "weight",
                            "mag_z",
                            "lum_z",
                        ]
                        + ["zredmagic_samp_" + str(i) for i in range(4)]
                    ]
                )
            )
for k, v in summary.items():
    np.testing.assert_allclose(v, data["summary"][k], rtol=0, atol=1e-6)
np.testing.assert_array_equal(counts[:, :-1], data["counts"])
np.testing.assert_allclose(weighted[:, :-1], data["weighted"], rtol=0, atol=1e-6)
np.testing.assert_allclose(draws, data["draws"], rtol=0, atol=1e-6)


def ordered(rows):
    return rows[rows[:, 0].argsort()]


native = ordered(np.concatenate(objects))
derived = ordered(np.asarray(data["objects"]))
np.testing.assert_array_equal(native[:, :4], derived[:, :4])
np.testing.assert_allclose(native, derived, rtol=0, atol=5.1e-6)
print("Verified", len(native), "galaxy details, all 30 slices and four redshift draws")

# Membership cross-check via independent spherical separation in declination strips.
centers = HEALPix(nside=4, order="ring")


def selected(ra, dec, center):
    sub = np.flatnonzero(abs(dec - center.dec.deg) <= 5)
    return sub[center.separation(SkyCoord(ra[sub], dec[sub], unit=u.deg)).deg <= 5]


for f in data["fields"]:
    ra, dec = centers.healpix_to_lonlat(f["id"])
    c = SkyCoord(ra, dec)
    assert origin.separation(c).deg > 10
    np.testing.assert_allclose([ra.deg, dec.deg], [f["ra"], f["dec"]], atol=1e-8)
    # Sample all mask pixel centers in this cap including any fractional edges.
    ids = hp.query_disc(4096, c.cartesian.xyz.value, np.deg2rad(5))
    with fits.open(mask) as hd:
        t = hd[1].data
        # RING mask sorted by pixel ID.
        area = t["FRACGOOD"][
            maskPixels.searchsorted(ids[footprint[ids]])
        ].sum() * grid.pixel_area.to_value(u.deg**2)
        assert abs(area - f["area"]) < 1e-6
    number = np.zeros(30)
    total = np.zeros(30)
    for path in paths:
        if path == mask:
            continue
        with fits.open(path) as hd:
            t = hd[1].data
            ids = selected(t["ra"], t["dec"], c)
            sub = t[ids]
            w = sub["weight"].astype(float)
            bins = np.ceil(sub["zredmagic"].astype(float) * 40).astype(int) - 7
            number += np.bincount(bins, weights=w > 0, minlength=30)
            total += np.bincount(bins, weights=w, minlength=30)
    np.testing.assert_array_equal(number, f["count"])
    np.testing.assert_allclose(total, f["sum"], rtol=0, atol=1e-6)
print("Checked", len(data["fields"]), "disjoint control apertures")
