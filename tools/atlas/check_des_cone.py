"""Reconstruct all galaxy cells and sampled controls with Astropy sky offsets."""

from pathlib import Path
import json
from astropy.coordinates import SkyCoord
import astropy.units as u
import numpy as np
from des_sources import source, digest

report = json.loads(Path("reports/des-cone.json").read_text())
cache = Path("public/cache") / (report["key"] + ".json")
assert digest(cache) == report["key"]
data = json.loads(cache.read_bytes())
w, h = data["width"], data["height"]
n = w * h
m = len(data["slices"])
frame = SkyCoord(*data["center"], unit="deg").skyoffset_frame()
counts = np.zeros((m, n), dtype=int)
weights = np.zeros((m, n))
controls = np.zeros_like(counts)
examples = np.zeros_like(counts)
for i, band in enumerate(data["slices"]):
    idx, c, v, q, a, b, ids = map(np.asarray, band["columns"])
    counts[i, idx], weights[i, idx], controls[i, idx], examples[i, idx] = (
        c,
        v,
        a + b,
        ids,
    )
    assert len(np.unique(idx)) == len(idx)
    np.testing.assert_allclose(
        [t.sum() for t in (c, v, q, a, b)], band["totals"], atol=0.001
    )
assert counts.sum() == report["galaxies"] and controls.sum() == report["randoms"]
assert abs(sum(data["area"]) - report["area"]) < 0.001
actual = np.zeros_like(counts)
real_weight = np.zeros_like(weights)
probes = 0
for name, info in report["sources"].items():
    if "mask" in name:
        continue
    random = "randoms" in name
    with source(name, info["sha256"]) as hd:
        rows = hd[1].data
        for start in range(0, len(rows), 250000):
            t = rows[start : start + 250000]
            t = t[::997] if random else t[t["weight"] > 0]
            sky = SkyCoord(t["ra"], t["dec"], unit="deg").transform_to(frame)
            x = np.floor(w / 2 - sky.lon.deg).astype(int)
            y = np.floor(h / 2 - np.sin(sky.lat.rad) * 180 / np.pi).astype(int)
            k = (
                np.digitize(
                    t["z" if random else "zredmagic"].astype(float),
                    np.arange(6, 7 + m) / 40,
                    right=True,
                )
                - 1
            )
            cells = y * w + x
            assert np.all((k >= 0) & (k < m) & (cells >= 0) & (cells < n))
            if random:
                assert np.all(controls[k, cells] > 0)
                probes += len(t)
            else:
                np.add.at(actual, (k, cells), 1)
                np.add.at(real_weight, (k, cells), t["weight"])
                assert np.all(examples[k, cells] <= t["coadd_object_id"])
                examples[
                    k[t["coadd_object_id"] == examples[k, cells]],
                    cells[t["coadd_object_id"] == examples[k, cells]],
                ] = 0
np.testing.assert_array_equal(actual, counts)
np.testing.assert_allclose(real_weight, weights, rtol=0, atol=1e-7)
assert not examples.any()
print(
    f"Astropy matched {counts.sum()} galaxies and {probes} sampled random positions in {m*n} cells."
)
