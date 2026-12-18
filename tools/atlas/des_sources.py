"""Pinned DES photometric samples and reproducible cache products."""

from pathlib import Path
import hashlib, json, subprocess, sys
from astropy.io import fits
import numpy as np

base = Path(".originals/des")
base.mkdir(exist_ok=True, parents=True)
cache = Path("public/cache")
cache.mkdir(exist_ok=True, parents=True)
url = "https://desdr-server.ncsa.illinois.edu/despublic/y3a2_files/redmagic/"
verify = "--verify" in sys.argv
sources = {}


def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for a in iter(lambda: f.read(4194304), b""):
            h.update(a)
    return h.hexdigest()


def source(name, key):
    p = base / name
    if not verify and not p.exists():
        tmp = p.with_suffix(".download")
        subprocess.run(
            ["curl", "-fsSL", "--retry", "3", "-o", str(tmp), url + name], check=True
        )
        if digest(tmp) != key:
            raise ValueError(name)
        tmp.replace(p)
    if digest(p) != key:
        raise ValueError(name)
    sources[name] = dict(url=url + name, sha256=key)
    return fits.open(p, memmap=True)


def save(obj):
    blob = json.dumps(obj, allow_nan=False, separators=(",", ":")).encode()
    key = hashlib.sha256(blob).hexdigest()
    p = cache / (key + ".json")
    if verify:
        assert digest(p) == key
    elif not p.exists() or digest(p) != key:
        tmp = p.with_suffix(".part")
        tmp.write_bytes(blob)
        tmp.replace(p)
    return key


bands = 30


def zbin(z):
    return np.searchsorted(np.arange(7, 37) / 40, z.astype(float), side="left")


files = [
    (
        "y3a2_gold2.2.1_redmagic_highdens.fits",
        "5f34a7b2f0ca2a7420551b5df9d9dbc07508333089036db619fa875b347f9319",
    ),
    (
        "y3a2_gold2.2.1_redmagic_highlum_highz.fits",
        "98c5b17736f87cb2aa10a19b4c5f1ea5560486125040076ad767cb914c435b3d",
    ),
]
