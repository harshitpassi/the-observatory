"""Robust translational registration for display. Never change measured sky positions."""

from pathlib import Path
import json
import numpy as np
from PIL import Image
from scipy.ndimage import maximum_filter, gaussian_filter
from scipy.spatial import cKDTree


def product(name):
    return json.loads(Path("reports/" + name + ".json").read_text())


def peaks(name):
    image = product(name)["image"]
    gray = Image.open("public/cache/" + image + ".jpg").convert("L")
    array = gaussian_filter(np.asarray(gray, dtype=np.float32), 1.2)
    y, x = np.where((array > 85) & (maximum_filter(array, size=11) == array))
    positions = []
    for a, b in zip(x, y):
        if not (5 < a < 5244 and 5 < b < 5244):
            continue
        cut = array[b - 3 : b + 4, a - 3 : a + 4]
        weights = cut - cut.min()
        if weights.sum() <= 0:
            continue
        offset = weights / weights.sum()
        positions.append(
            [
                a + 0.5 + offset.sum(0) @ np.arange(-3, 4),
                b + 0.5 + offset.sum(1) @ np.arange(-3, 4),
            ]
        )
    return np.array(positions)


hst = peaks("hudf")
webb = peaks("nircam")
# Mutual neighbors only. Split by alternating spatial tiles before estimating
# a robust translation. Holdout distances include outliers within the initial gate.
distance, index = cKDTree(webb).query(hst)
_, reverse = cKDTree(hst).query(webb)
valid = (distance < 8) & (reverse[index] == np.arange(len(hst)))
training = (np.floor(hst[:, 0] / 250) + np.floor(hst[:, 1] / 250)) % 2 == 0
delta = webb[index] - hst
shift = np.median(delta[training & valid], axis=0)
test = delta[~training & valid]
before = np.linalg.norm(test, axis=1)
after = np.linalg.norm(test - shift, axis=1)
assert len(test) > 250 and np.median(after) < 1 and np.median(before) > 3
checks = {}
for name, peaks_used in [("hudf", hst), ("jades", webb)]:
    data = json.loads(
        Path("public/cache/" + product(name)["catalog"] + ".json").read_bytes()
    )
    if name == "hudf":
        data = data["rows"]
    pos = np.array([[r["x"], r["y"]] for r in data])
    dist, indices = cKDTree(peaks_used).query(pos)
    offsets = (pos - peaks_used[indices])[dist < 6]
    residual = np.median(offsets, axis=0)
    assert np.linalg.norm(residual) < 0.5
    checks[name] = dict(pairs=len(offsets), medianOffsetPixels=residual.tolist())
report = dict(
    hubbleToWebbPixels=shift.tolist(),
    training=int((training & valid).sum()),
    holdout=len(test),
    medianBefore=float(np.median(before)),
    medianAfter=float(np.median(after)),
    p90After=float(np.percentile(after, 90)),
    checks=checks,
    images=[product(n)["image"] for n in ["hudf", "nircam"]],
    recipe="Mutual bright peaks within 8 display pixels, alternating 250-pixel tiles withheld. Translation only, in x right / y down, 60 mas per pixel. No coordinate or photometry edits.",
)
Path("reports/registration.json").write_text(json.dumps(report, indent=2) + "\n")
print(report)
