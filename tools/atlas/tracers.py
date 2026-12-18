"""Join the VAST v1.3.1 volume-limited tracer IDs to NASA-Sloan Atlas v1_0_1."""

import hashlib, json, subprocess, sys
from pathlib import Path
from astropy.io import fits
from scipy.integrate import cumulative_simpson
import numpy as np

verify = "--verify" in sys.argv
base = Path(".originals/vast")
base.mkdir(exist_ok=True, parents=True)
cache = Path("public/cache")
catalog = json.loads(Path("reports/vast.json").read_text())
meta = {}


def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(2**22), b""):
            h.update(chunk)
    return h.hexdigest()


def source(name, sha, url=None):
    url = url or "https://zenodo.org/api/records/11043278/files/" + name + "/content"
    p = base / name
    if not p.exists() and not verify:
        tmp = p.with_suffix(".download")
        subprocess.run(
            ["curl", "-fLsS", "--retry", "3", "-o", str(tmp), url], check=True
        )
        if digest(tmp) != sha:
            raise ValueError(name)
        tmp.replace(p)
    if digest(p) != sha:
        raise ValueError(name)
    meta[name] = dict(url=url, sha256=sha)
    return p


def table(method, kind, sha):
    return np.loadtxt(
        source("V2_" + method + "-nsa_v1_0_1_Planck2018_" + kind + ".dat", sha),
        dtype=np.int64,
    )


g = table(
    "VIDE",
    "galzones",
    "ff87e9b24919dfd18e5030a570597e9be9c30550856578de8562244113d0f4f1",
)
v = table(
    "VIDE",
    "zonevoids",
    "38f617b03fa12df9dd76845036d6407aeae0f87f4ecf97163c801d667082d50c",
)
r = table(
    "REVOLVER",
    "zonevoids",
    "5e4e8ed4435e668bfb69a05a5d718e580e6bfa23c3221358bd3ef56981b33fa4",
)
assert g.shape == (194125, 5) and np.all(np.diff(g[:, 0]) > 0) and not g[:, 4].any()
assert np.array_equal(np.unique(g[:, 1]), np.arange(1037))
for zones, n in [(v, 531), (r, 518)]:
    assert np.array_equal(zones[:, 0], np.arange(1037))
    assert np.array_equal(np.unique(zones[:, 1]), np.arange(-1, n))
    assert np.all((zones[:, 2] >= -1) & (zones[:, 2] < n))
assert np.array_equal(r[:, 1], r[:, 2])
nsa = source(
    "nsa.fits",
    "0992d9824d06c4984ae492ef05236856f53679294dd1f4ec150109867a65b677",
    "https://dr17.sdss.org/sas/dr17/sdss/atlas/v1/nsa_v1_0_1.fits",
)
with fits.open(nsa, memmap=True) as hd:
    t = hd[1].data
    ids = t["NSAID"]
    order = np.argsort(ids)
    assert len(t) == 641409 and np.all(np.diff(ids[order]) > 0)
    j = order[np.searchsorted(ids[order], g[:, 0])]
    assert np.array_equal(ids[j], g[:, 0])
    ra, dec, z = [t[k][j].astype(float) for k in ["RA", "DEC", "Z"]]
assert np.isfinite([ra, dec, z]).all() and z.min() > 0 and z.max() <= 0.114001, (
    z.min(),
    z.max(),
)
# Flat LCDM in h^-1 Mpc, sampled to dz < 0.000002, no velocity corrections.
grid = np.linspace(0, 0.115, 100001)
dc = cumulative_simpson(
    2997.92458 / np.sqrt(0.315 * (1 + grid) ** 3 + 0.685), x=grid, initial=0
)
d = np.interp(z, grid, dc)
a, b = np.radians(ra), np.radians(dec)
xyz = np.column_stack(
    [d * np.cos(a) * np.cos(b), d * np.sin(a) * np.cos(b), d * np.sin(b)]
)
voids = json.loads((cache / (catalog["catalog"] + ".json")).read_text())
mask = np.array(list(voids["mask"])) == "1"
inside = mask[ra.astype(int) * 180 + dec.astype(int) + 90] & (d <= voids["bounds"][1])
# Preserve published galaxy/zone IDs. Source void IDs are zero-based.
zones = np.column_stack([v[:, 1:], r[:, 1]]).tolist()
small, large, rev = np.array(zones)[g[:, 1]].T
stats = np.bincount((small >= 0).astype(int) + 2 * (rev >= 0), minlength=4)
assert stats.tolist() == [22516, 11840, 46547, 113222]
data = dict(
    zones=zones, rows=np.column_stack([g[:, :4], ra, dec, z, xyz, inside]).tolist()
)
blob = json.dumps(data, separators=(",", ":"), allow_nan=False).encode()
key = hashlib.sha256(blob).hexdigest()
path = cache / (key + ".json")
manifest = Path("reports/tracers.json")
report = dict(
    sources=meta,
    mask=catalog["catalog"],
    sha256=key,
    rows=len(g),
    inside=int(inside.sum()),
    edge=int(g[:, 3].sum()),
    nested=int((small != large).sum()),
    counts=stats.tolist(),
    omegaM=0.315,
)
if verify:
    saved = json.loads(manifest.read_text())
    path = cache / (saved["sha256"] + ".json")
    assert digest(path) == saved["sha256"]
    report["sha256"] = saved["sha256"]
    assert saved == report
    stored = json.loads(path.read_text())
    assert stored["zones"] == zones
    np.testing.assert_allclose(stored["rows"], data["rows"], atol=1e-9, rtol=0)
else:
    if not path.exists() or digest(path) != key:
        tmp = path.with_suffix(".part")
        tmp.write_bytes(blob)
        tmp.replace(path)
    if not manifest.exists() or json.loads(manifest.read_text()) != report:
        manifest.write_text(json.dumps(report, indent=2) + "\n")
print(
    "VAST tracer cross-match", report["rows"], report["inside"], report["nested"], key
)
