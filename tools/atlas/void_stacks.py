"""Aggregate counts and surveyed shell volumes around VAST centers."""

from pathlib import Path
import json, hashlib, sys
from scipy.spatial import cKDTree
from scipy.stats import qmc
import numpy as np


def read(name, key):
    meta = json.loads(Path("reports/" + name + ".json").read_text())
    file = Path("public/cache/" + meta[key] + ".json")
    assert hashlib.sha256(file.read_bytes()).hexdigest() == meta[key]
    return json.loads(file.read_text()), meta[key]


data, catalog = read("vast", "catalog")
tracers, source = read("tracers", "sha256")
mask = np.array(list(data["mask"])).reshape((360, 180)) == "1"
dec = np.deg2rad(np.r_[-90, np.arange(-90, 0), np.arange(1, 91)])
volume = (
    (mask * np.diff(np.sin(dec))).sum()
    * np.pi
    / 180
    * (data["bounds"][1] ** 3 - data["bounds"][0] ** 3)
    / 3
)
g = np.array(tracers["rows"])
xyz = g[g[:, 10] == 1, 7:10]
mean = len(xyz) / volume
tree = cKDTree(xyz)
edges = np.arange(13) / 4
weights = 4 * np.pi / 3 * np.diff(edges**3)
result = {
    "tracers": source,
    "catalog": catalog,
    "probes": 2048,
    "bootstraps": 512,
    "mean": mean,
    "stacks": {},
}


def samples(seed):
    a, b, c = qmc.Sobol(3, seed=seed).random_base2(11).T
    theta = a * 2 * np.pi
    z = 2 * b - 1
    r = np.sqrt(1 - z * z)
    direction = np.column_stack([np.cos(theta) * r, np.sin(theta) * r, z])
    scale = np.cbrt(edges[:-1, None] ** 3 + c[None, :] * np.diff(edges**3)[:, None])
    return direction.T[:, None, :] * scale[None, :, :]


# Independent scrambles rotate through the catalog to avoid repeated grid alignments.
grids = [samples(i + 85) for i in range(32)]
for method in ["VoidFinder", "VIDE", "REVOLVER"]:
    rows = data[method]
    counts, full, observed = [], [], []
    for i, row in enumerate(rows):
        p = np.array([row[k] for k in "xyz"])
        radius = row["re"]
        near = tree.query_ball_point(p, 3 * radius)
        radii = np.linalg.norm(xyz[near] - p, axis=1) / radius
        counts.append(np.histogram(radii, edges)[0])
        x, y, z = p[:, None, None] + radius * grids[i % len(grids)]
        d = np.sqrt(x * x + y * y + z * z)
        ra = np.degrees(np.arctan2(y, x)) % 360
        dec = np.trunc(np.degrees(np.arcsin(z / d))) + 90
        valid = (
            (d <= data["bounds"][1])
            & (d >= data["bounds"][0])
            & mask[ra.astype(int), dec.astype(int)]
        )
        full.append(radius**3 * weights * mean)
        observed.append(full[-1] * valid.mean(axis=1))
    for subset in ["all", "interior"]:
        take = np.array([subset == "all" or not row["edge"] for row in rows])
        c, f, o = [np.array(v)[take] for v in [counts, full, observed]]
        rng = np.random.default_rng(991)
        draws = rng.integers(0, len(c), size=(512, len(c)))
        ratios = c[draws].sum(axis=1) / o[draws].sum(axis=1)
        limits = np.quantile(ratios, [0.16, 0.84], axis=0).T
        bins = []
        for count, total, expected, interval in zip(
            c.sum(0), f.sum(0), o.sum(0), limits
        ):
            bins.append(
                dict(
                    count=int(count),
                    fraction=float(expected / total),
                    expected=float(expected),
                    raw=float(count / total),
                    ratio=float(count / expected),
                    interval=interval.tolist(),
                )
            )
        result["stacks"][method + "-" + subset] = dict(centers=len(c), bins=bins)
        print(method, subset, len(c), [round(b["ratio"], 2) for b in bins])
p = Path("reports/void-stacks.json")
if "--verify" in sys.argv:
    saved = json.loads(p.read_text())
    for name, group in result["stacks"].items():
        target = saved["stacks"][name]
        assert target["centers"] == group["centers"]
        for b, t in zip(group["bins"], target["bins"]):
            for k, v in b.items():
                np.testing.assert_allclose(v, t[k], rtol=1e-9, atol=1e-9)
        assert len(target["bins"]) == 12
    assert saved["catalog"] == catalog and saved["tracers"] == source
else:
    payload = json.dumps(result, indent=2) + "\n"
    if not p.exists() or p.read_text() != payload:
        p.write_text(payload)
