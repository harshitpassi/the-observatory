"""Pin original RASS and Planck products and serve NESTED float32 tiles."""

import hashlib, json, subprocess, sys
from pathlib import Path
from astropy.io import fits
import numpy as np
import healpy as hp

root = Path(".originals/clusters")
cache = Path("public/cache/planck")
root.mkdir(exist_ok=True, parents=True)
cache.mkdir(exist_ok=True, parents=True)
n = 1 << 18


def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(2**22), b""):
            h.update(chunk)
    return h.hexdigest()


def store(a):
    b = a.astype("<f4").tobytes()
    key = hashlib.sha256(b).hexdigest()
    p = cache / (key + ".bin")
    if p.exists() and digest(p) == key:
        return key
    tmp = p.with_suffix(".part")
    tmp.write_bytes(b)
    tmp.replace(p)
    return key


def validate(name, sha):
    path = root / (name + ".fits")
    if digest(path) != sha:
        raise ValueError(name)
    return fits.open(path, memmap=True)


def check(h, order):
    assert (
        h["ORDERING"] == order
        and h["NSIDE"] == 2048
        and h["COORDSYS"] in ("GALACTIC", "G")
    )


def planck():
    hashes = dict(
        masks="908011c71e751f4317a431492893b7724b4c1308bcd1881ab8f0c645c8a20fb4",
        milca="125dd5fda5838c9a96a150aea53d1f5f79757112249a432a7ded1c605c13c0c6",
        nilc="0c5b0dbdc851ab87346fb669d862138963be5c768b4040225fde045a639e997b",
    )
    if not all((root / (name + ".fits")).exists() for name in hashes):
        subprocess.run([sys.executable, "tools/atlas/sz_download.py"], check=True)
    with validate("masks", hashes["masks"]) as m, validate(
        "milca", hashes["milca"]
    ) as a, validate("nilc", hashes["nilc"]) as b:
        check(m[1].header, "NESTED")
        for f in [a, b]:
            check(f[1].header, "RING")
            assert f[1].header["TUNIT1"] == "y full"
        tiles = []
        count = 0
        for i in range(192):
            sl = slice(i * n, (i + 1) * n)
            ring = hp.nest2ring(2048, np.arange(sl.start, sl.stop))
            v = a[1].data["FULL"][ring]
            w = b[1].data["FULL"][ring]
            good = (
                (m[1].data["M1"][sl] >= 0.999)
                & (m[1].data["M5"][sl] == 1)
                & (b[1].data["MASK"][ring] == 1)
                & np.isfinite(v)
                & np.isfinite(w)
                & (v > -1e25)
                & (w > -1e25)
            )
            v[~good] = np.nan
            w[~good] = np.nan
            count += int(good.sum())
            tiles.append(store(np.stack([v, w])))
    return dict(
        url="https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/maps/component-maps/foregrounds/COM_CompMap_Compton-SZMap_R2.02.tgz",
        hashes=hashes,
        accepted=count,
        tiles=tiles,
    )


def rosat():
    hashes = {
        "RASS_1_2048": "950fd56c7283aa41059ba15f0716c928eda0e2825099fdca6f34d76b0ae4eb9f",
        "RASS_EXP_1_2048": "0ba395b136bd1511f87bbfcf1a041925fb369880213e9e94493d2b5f884a522f",
    }
    url = "https://cade.irap.omp.eu/documents/Ancillary/RASS/"
    for name, sha in hashes.items():
        p = root / (name + ".fits")
        if not p.exists():
            tmp = p.with_suffix(".part")
            subprocess.run(
                ["curl", "-fsSL", "--retry", "3", "-o", str(tmp), url + p.name],
                check=True,
            )
            if digest(tmp) != sha:
                raise ValueError(name)
            tmp.replace(p)
    with validate("RASS_1_2048", hashes["RASS_1_2048"]) as a, validate(
        "RASS_EXP_1_2048", hashes["RASS_EXP_1_2048"]
    ) as b:
        for f in [a, b]:
            check(f[1].header, "NESTED")
        assert a[1].header["BUNIT"] == "counts/sec" and b[1].header["BUNIT"] == "sec"
        v = a[1].data.field(0).reshape(-1)
        w = b[1].data.field(0).reshape(-1)
        assert v.size == w.size == 192 * n
        good = (w > 0) & np.isfinite(w) & np.isfinite(v) & (v >= 0)
        tiles = []
        for i in range(192):
            sl = slice(i * n, (i + 1) * n)
            tile = np.stack([v[sl], w[sl]])
            tile[:, ~good[sl]] = np.nan
            tiles.append(store(tile))
        return dict(url=url, hashes=hashes, accepted=int(good.sum()), tiles=tiles)


for name, build in [("sz", planck), ("rass", rosat)]:
    if len(sys.argv) > 1 and name != sys.argv[1]:
        continue
    data = build()
    report = Path("reports/" + name + ".json")
    payload = json.dumps(data, indent=2) + "\n"
    if not report.exists() or report.read_text() != payload:
        tmp = report.with_suffix(".tmp")
        tmp.write_text(payload)
        tmp.replace(report)
    print(name, data["accepted"])
