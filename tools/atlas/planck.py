"""Build confidence-masked native SMICA tiles and a conservative display pyramid."""

from pathlib import Path
import hashlib, json, subprocess
import numpy as np
from astropy.io import fits

root = Path(".originals/planck")
cache = Path("public/cache/planck")
for p in (root, cache):
    p.mkdir(exist_ok=True, parents=True)
base = "https://irsa.ipac.caltech.edu/data/Planck/release_3/"
product = "COM_CMB_IQU-smica_2048_R3.00_full"
url = "https://pla.esac.esa.int/pla/aio/product-action?MAP.MAP_ID=" + product + ".fits"


def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for chunk in iter(lambda: f.read(2**22), b""):
            h.update(chunk)
    return h.hexdigest()


def source(file, url, sha):
    p = root / file
    if not p.exists():
        tmp = p.with_suffix(".part")
        subprocess.run(
            ["curl", "-fLsS", "--retry", "3", "-o", str(tmp), url], check=True
        )
        if digest(tmp) != sha:
            raise ValueError(file)
        tmp.replace(p)
    elif digest(p) != sha:
        raise ValueError(file)
    return p


spectra = {}
for name, file, sha in [
    (
        "TT",
        "TT-binned_R3.01.txt",
        "ed2b8b51b033e668e661f6cf4eb7705f15bcaf358189dfc4a4481cc7020130cd",
    ),
    (
        "TE",
        "TE-binned_R3.02.txt",
        "191a588f9000885e931739ddb4f88717c29f79a45abd337837dac8032aed0137",
    ),
    (
        "EE",
        "EE-binned_R3.02.txt",
        "bd30fc1121c0d1c2e1a6ac997b30ac14ea1fdd42bc91ecc40d594c00463ffdb2",
    ),
]:
    link = base + "ancillary-data/cosmoparams/COM_PowerSpect_CMB-" + file
    rows = np.loadtxt(source(file, link, sha))
    if (
        rows.shape != (83 if name == "TT" else 66, 5)
        or not np.all(np.diff(rows[:, 0]) > 0)
        or not np.all(np.isfinite(rows))
    ):
        raise ValueError(file)
    spectra[name] = dict(url=link, sha256=sha, bins=rows.tolist())
Path("reports/planck-spectra.json").write_text(json.dumps(spectra, indent=2) + "\n")
sha = "60952c645eb33d151905ddf5837477e15ca02a3261feca4ceca3c3feece4f9ac"
p = source("smica.fits", url, sha)


def write(a):
    data = a.astype("<f4").tobytes()
    key = hashlib.sha256(data).hexdigest()
    path = cache / (key + ".bin")
    tmp = path.with_suffix(".tmp")
    tmp.write_bytes(data)
    tmp.replace(path)
    return key


with fits.open(p, memmap=True) as f:
    h = f[1].header
    if any(
        h[k] != v
        for k, v in dict(
            NSIDE=2048,
            ORDERING="NESTED",
            COORDSYS="GALACTIC",
            POLCCONV="COSMO",
            NAXIS2=12 * 2048**2,
        ).items()
    ):
        raise ValueError("geometry")
    layers = {}
    for i, name in enumerate(["I_STOKES", "Q_STOKES", "U_STOKES"]):
        assert h["TUNIT" + str(i + 1)] == "K_CMB"
        mask = "TMASK" if i == 0 else "PMASK"
        overview = []
        tiles = []
        accepted = 0
        for j in range(192):
            rows = f[1].data[j * 262144 : (j + 1) * 262144]
            a = rows[name].astype("<f4")
            m = rows[mask]
            if not np.all((m == 0) | (m == 1)):
                raise ValueError(mask)
            a[(m == 0) | (a < -1e25) | ~np.isfinite(a)] = np.nan
            accepted += int(np.isfinite(a).sum())
            tiles.append(write(a))
            # In NESTED ordering, each parent has 16 consecutive descendants.
            # Retain no partially masked parents. Q and U previews average local
            # components only, never used to estimate polarization statistics.
            overview.append(a.reshape(-1, 16).mean(axis=1, dtype=np.float64))
        preview = np.concatenate(overview)
        layers[name] = dict(
            mask=mask,
            accepted=accepted,
            overviewAccepted=int(np.isfinite(preview).sum()),
            overview=write(preview),
            tiles=tiles,
        )
        print(name, accepted)
    report = dict(
        url=url,
        documentation=base + "all-sky-maps/previews/" + product + "/index.html",
        sha256=sha,
        ordering=h["ORDERING"],
        frame=h["COORDSYS"],
        convention=h["POLCCONV"],
        nside=h["NSIDE"],
        pixels=h["NAXIS2"],
        units="K_CMB",
        beamColumns=f[2].columns.names,
        layers=layers,
    )
    Path("reports/planck.json").write_text(json.dumps(report, indent=2) + "\n")
