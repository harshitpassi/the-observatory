"""Pack DES photometric galaxies in thin radial slices for on-demand 3D viewing."""

import base64
import numpy as np
import json
from pathlib import Path
from des_sources import source, save, sources, verify, zbin, bands, files

# Angular coordinates remain float64, z and z error retain native float32.
typ = np.dtype(
    [
        ("ra", "<f8"),
        ("dec", "<f8"),
        ("z", "<f4"),
        ("error", "<f4"),
        ("id", "<u4"),
        ("weight", "<f4"),
    ]
)


def tile(rows):
    return {
        "count": len(rows),
        "key": save(base64.b64encode(rows.tobytes()).decode("ascii")),
    }


def extract(name, sha):
    with source(name, sha) as hd:
        t = hd[1].data
        valid = t["weight"] > 0
        ids = t["coadd_object_id"][valid]
        assert ids.min() > 0 and ids.max() <= 2**32 - 1
        a = np.empty(len(ids), dtype=typ)
        for k, col in zip(
            typ.names,
            ["ra", "dec", "zredmagic", "zredmagic_e", "coadd_object_id", "weight"],
        ):
            a[k] = t[col][valid]
            assert np.isfinite(a[k]).all()
        assert a["z"].min() > 0.15 and a["z"].max() <= 0.9 and a["error"].min() >= 0
        return a


rows = np.concatenate([extract(*pair) for pair in files])
assert len(rows) == 2594036
bins = zbin(rows["z"])
tiles = [tile(rows[bins == i]) for i in range(bands)]
assert sum(t["count"] for t in tiles) == len(rows)
preview = tile(
    rows[np.random.default_rng(20957).choice(len(rows), size=100000, replace=False)]
)
# Sorted ID ranges keep a direct lookup to one index request plus a single slice.
index = np.empty(len(rows), dtype=[("id", "<u4"), ("bin", "u1")])
index["id"], index["bin"] = rows["id"], bins
index.sort(order="id")
assert np.all(index["id"][1:] > index["id"][:-1])
shards = [
    dict(lo=int(chunk["id"][0]), hi=int(chunk["id"][-1]), **tile(chunk))
    for chunk in np.array_split(index, 64)
]
report = dict(
    sources=sources, index=shards, bands=tiles, preview=preview, count=len(rows)
)
file = Path("reports/des-space.json")
if verify:
    assert json.loads(file.read_text()) == report
else:
    text = json.dumps(report, indent=2) + "\n"
    if not file.exists() or file.read_text() != text:
        file.write_text(text)
print(
    "DES 3D",
    len(rows),
    "galaxies",
    len(tiles),
    "slices",
    len(np.unique(rows["id"])),
    "unique IDs",
)
