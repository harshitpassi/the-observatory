"""Common-resolution temperature comparison and a forward-modelled cross-spectrum."""

import os

os.environ["OMP_NUM_THREADS"] = "2"
import hashlib, json, subprocess
from pathlib import Path
import numpy as np
from astropy.io import fits
import healpy as hp
from numpy.polynomial.legendre import legvander, leggauss

root = Path(".originals/planck")
cache = Path("public/cache/planck")


def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(2**22), b""):
            h.update(chunk)
    return h.hexdigest()


sources = {}


def product(name, url, sha):
    p = root / name
    if not p.exists():
        tmp = p.with_suffix(".part")
        subprocess.run(
            ["curl", "-fLsS", "--retry", "3", "-o", str(tmp), url], check=True
        )
        if digest(tmp) != sha:
            raise ValueError(name)
        tmp.replace(p)
    if digest(p) != sha:
        raise ValueError(name)
    sources[name] = dict(url=url, sha256=sha)
    return p


def report(name):
    return json.loads(Path("reports/" + name + ".json").read_text())


planck = report("planck")
wmap = report("wmap")
maskfile = product(
    "kq75.fits",
    "https://lambda.gsfc.nasa.gov/data/map/dr5/ancillary/masks/wmap_temperature_kq75_analysis_mask_r9_9yr_v5.fits",
    "888e7e22f0f242ce3ffdc3cf0ef117fd34d95d24de6386be1d5b39484b30601e",
)
theoryname = "base-plikHM-TTTEEE-lowl-lowE-lensing-minimum-theory_R3.01.txt"
theoryfile = product(
    theoryname,
    "https://irsa.ipac.caltech.edu/data/Planck/release_3/ancillary-data/cosmoparams/COM_PowerSpect_CMB-"
    + theoryname,
    "50eecd4422e22026070bdacf9fa8a7e7ef3badf4fa50fffea040df669715cf51",
)
smica = product("smica.fits", planck["url"], planck["sha256"])
wp = Path(".originals/wmap.fits")
assert digest(wp) == wmap["originalSha256"]
N = 128
L = 160
last = 17
width = 5
ell = np.arange(L + 1)
dl = ell * (ell + 1) / (2 * np.pi)
beam = hp.gauss_beam(np.deg2rad(width), lmax=L) * hp.pixwin(N, lmax=L)
beam[:2] = 0


def transform(values, nside, response):
    # Native input maps in NESTED order. Truncate only after matching the beam.
    m = hp.reorder(values, n2r=True)
    if not np.isfinite(m).all() or np.max(np.abs(m)) > 1e5:
        raise ValueError("bad input")
    a = hp.map2alm(m, lmax=L, iter=0, pol=False, use_weights=True)
    transfer = np.zeros(L + 1)
    transfer[2:] = beam[2:] / (response[2:] * hp.pixwin(nside, lmax=L)[2:])
    return hp.alm2map(hp.almxfl(a, transfer), N, pol=False)


with fits.open(smica) as f:
    d = f[1].data
    # Inpainting is used only for the smoothing convolution. Exclude all
    # children intersecting either source exclusion mask in the output.
    good = (d["TMASK"].reshape(-1, 256).min(1) == 1) & (
        d["TMASKINP"].reshape(-1, 256).min(1) == 1
    )
    p = transform(
        d["I_STOKES_INP"].astype(float) * 1e6, 2048, f[2].data["INT_BEAM"][: L + 1]
    )
with fits.open(maskfile) as f:
    assert f[1].header["ORDERING"] == "NESTED" and f[1].header["NSIDE"] == 512
    good &= f[1].data["TEMPERATURE"].reshape(-1, 16).min(1) == 1
with fits.open(wp) as f:
    w = transform(
        f[1].data["TEMPERATURE"].astype(float) * 1e3,
        512,
        hp.gauss_beam(np.deg2rad(1), lmax=L),
    )
mask = hp.reorder(good.astype(float), n2r=True)


def save(values):
    arr = hp.reorder(values, r2n=True).astype("<f4")
    arr[~good] = np.nan
    raw = arr.tobytes()
    key = hashlib.sha256(raw).hexdigest()
    (cache / (key + ".bin")).write_bytes(raw)
    return key


maps = {"planck": save(p), "wmap": save(w)}


# The pseudo-Cl coupling operator equals multiplication of correlation
# functions in real space. Quadrature integrates all retained products.
def predict(mask_cl, input_cl):
    x, weights = leggauss(L + last + 1)
    P = legvander(x, L + last)
    k = (2 * np.arange(P.shape[1]) + 1) / (4 * np.pi)
    corr_mask = P @ (mask_cl * k)
    corr_sky = P[:, : L + 1] @ (input_cl * k[: L + 1])
    return 2 * np.pi * P[:, : last + 1].T @ (weights * corr_mask * corr_sky)


theory = np.loadtxt(theoryfile)[: L - 1, :2]
assert np.array_equal(theory[:, 0], ell[2:])
cl = np.zeros(L + 1)
cl[2:] = theory[:, 1] / dl[2:] * beam[2:] ** 2
whole = np.zeros(L + last + 1)
whole[0] = 4 * np.pi
assert np.allclose(predict(whole, cl), cl[: last + 1], rtol=1e-9, atol=1e-8)


def alm(m, lmax=last):
    return hp.map2alm(m, lmax=lmax, iter=0, pol=False)


def power(a, b):
    return hp.alm2cl(a, b) * dl[: last + 1]


expected = predict(hp.alm2cl(alm(mask, L + last)), cl) * dl[: last + 1]
a, b = alm(p * mask), alm(w * mask)
cross = power(a, b)
pa, wa = power(a, a), power(b, b)
np.random.seed(54891)
sims = []
for _ in range(256):
    simulated = hp.alm2map(hp.synalm(cl, lmax=L), N, pol=False)
    s = alm(mask * simulated)
    sims.append(power(s, s))
sims = np.array(sims)
lo, hi = np.percentile(sims, [16, 84], axis=0)
z = (
    (np.mean(sims, axis=0)[2:] - expected[2:])
    / np.std(sims, axis=0)[2:]
    * np.sqrt(len(sims))
)
if max(abs(z)) > 4:
    raise ValueError("mask coupling failed simulation check")
rows = [
    dict(
        ell=i,
        planck=pa[i],
        wmap=wa[i],
        cross=cross[i],
        model=expected[i],
        lo=lo[i],
        hi=hi[i],
    )
    for i in range(2, last + 1)
]
valid = mask > 0
stats = dict(
    accepted=int(good.sum()),
    total=len(good),
    rms=float(np.sqrt(np.mean((p[valid] - w[valid]) ** 2))),
    correlation=float(np.corrcoef(p[valid], w[valid])[0, 1]),
)
result = dict(
    sources=sources,
    wmapSha256=wmap["originalSha256"],
    maps=maps,
    nside=N,
    fwhm=width,
    lmax=L,
    stats=stats,
    simulations=len(sims),
    maxSimulationMeanErrorSE=max(abs(z)),
    rows=rows,
)
Path("reports/matched.json").write_text(
    json.dumps(result, indent=2, allow_nan=False) + "\n"
)
print(stats, max(abs(z)), rows[0])
