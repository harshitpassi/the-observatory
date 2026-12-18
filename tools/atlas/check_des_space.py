"""Verify every DES 3D ID, photo-z, sky position, weight and bin against native FITS."""

import json, base64, hashlib
from pathlib import Path
import numpy as np
from astropy.io import fits
from astropy.cosmology import FlatLambdaCDM
from astropy.coordinates import SkyCoord
import astropy.units as u

meta = json.loads(Path("reports/des-space.json").read_text())
cols = ["ra", "dec", "zredmagic", "zredmagic_e", "coadd_object_id", "weight"]
src = []
for name in meta["sources"]:
    with fits.open(Path(".originals/des") / name, memmap=True) as hd:
        t = hd[1].data
        src.append(np.column_stack([t[col] for col in cols]))
rows = np.concatenate(src)
rows = rows[rows[:, 5] > 0]
order = np.argsort(rows[:, 4])
assert len(order) == 2594036
assert np.all(np.diff(rows[order, 4]) > 0)
seen = np.zeros(len(rows), np.int32)
samples = []
for i, tile in enumerate(meta["bands"] + [meta["preview"]]):
    blob = Path("public/cache/" + tile["key"] + ".json").read_bytes()
    assert hashlib.sha256(blob).hexdigest() == tile["key"]
    raw = base64.b64decode(json.loads(blob), validate=True)
    a = np.frombuffer(raw, "<f8").reshape(-1, 4)
    f = np.frombuffer(raw, "<f4").reshape(-1, 8)
    ids = np.frombuffer(raw, "<u4").reshape(-1, 8)[:, 6]
    assert len(ids) == tile["count"] and len(ids) == len(np.unique(ids))
    ix = order[np.searchsorted(rows[order, 4], ids)]
    native = rows[ix]
    np.testing.assert_array_equal(ids, native[:, 4])
    np.testing.assert_array_equal(a[:, :2], native[:, :2])
    np.testing.assert_array_equal(f[:, 4:6], native[:, 2:4])
    np.testing.assert_array_equal(f[:, 7], native[:, 5].astype(np.float32))
    if i < 30:
        assert (native[:, 2] > (i + 6) / 40).all() and (
            native[:, 2] <= (i + 7) / 40
        ).all()
        seen[ix] += 1
    samples.append(native[0])
assert np.all(seen == 1)
s = np.array(samples)
c = SkyCoord(
    ra=s[:, 0] * u.deg,
    dec=s[:, 1] * u.deg,
    distance=FlatLambdaCDM(H0=70, Om0=0.3).comoving_distance(s[:, 2]),
)
print(
    len(rows),
    "unique galaxies in exactly one slice. Preview verified:",
    meta["preview"]["count"],
)
for i in [0, 19, 20, 29, 30]:
    print(i, s[i].tolist(), c[i].cartesian.xyz.value.tolist())
offset = 0
for part in meta["index"]:
    blob = Path("public/cache/" + part["key"] + ".json").read_bytes()
    assert hashlib.sha256(blob).hexdigest() == part["key"]
    raw = np.frombuffer(
        base64.b64decode(json.loads(blob), validate=True), "u1"
    ).reshape(-1, 5)
    ids = raw[:, :4].copy().view("<u4").ravel()
    assert len(ids) == part["count"] and ids[0] == part["lo"] and ids[-1] == part["hi"]
    native = rows[order[offset : offset + len(ids)]]
    np.testing.assert_array_equal(ids, native[:, 4])
    np.testing.assert_array_equal(raw[:, 4], np.ceil(native[:, 2] * 40) - 7)
    offset += len(ids)
assert offset == len(rows)
print("Verified ID lookup for", offset, "galaxies")
