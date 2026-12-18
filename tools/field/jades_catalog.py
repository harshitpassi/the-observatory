"""Link JADES DR4 NIRSpec observations to the XDF display grid."""

from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from pathlib import Path
import json
import subprocess
from astropy.io import fits
from astropy.wcs import WCS
import numpy as np

base = Path(".originals/jades")
base.mkdir(exist_ok=True, parents=True)
cache = Path("public/cache")
sources = Path("tools/field/jades-sources.json")
root = "https://archive.stsci.edu/hlsps/jades/dr4/goods-s/"
catalog = (
    root
    + "catalogs/hlsp_jades_jwst_nirspec_goods-s_clear-prism-gratings-line-fluxes_v1.2_catalog.fits"
)


def digest(data):
    return sha256(data).hexdigest()


def fetch(item):
    name, info = item
    file = base / name
    temp = file if file.exists() else file.with_suffix(".part")
    if temp != file:
        subprocess.run(
            [
                "curl",
                "-fsSL",
                "--retry",
                "3",
                "--max-time",
                "300",
                info["url"],
                "-o",
                str(temp),
            ],
            check=True,
        )
    key = digest(temp.read_bytes())
    if info.get("sha256", key) != key:
        raise ValueError("Unexpected release " + name)
    if temp != file:
        temp.replace(file)
    return name, dict(url=info["url"], sha256=key)


def records():
    w = WCS(fits.getheader(next(Path(".originals/hudf").glob("*606w*sci.fits"))))
    f = fits.open(base / "dr4.fits")
    obs = f["Obs_info"].data
    prism = f["R100_5pix"].data
    assert len(obs) == 3387 and np.array_equal(obs["Unique_ID"], prism["Unique_ID"])
    x, y = w.all_world2pix(obs["RA_TARG"], obs["DEC_TARG"], 0)
    inside = (x >= -0.5) & (x < 5249.5) & (y >= -0.5) & (y < 5249.5)
    assert inside.sum() == 1984
    return obs, prism, x, y, np.flatnonzero(inside)


def spectrum_url(row):
    tier = str(row["TIER"])
    return (
        root
        + f"spectra/clear-prism/{tier}/hlsp_jades_jwst_nirspec_{tier}-{int(row['NIRSpec_ID']):08d}_clear-prism_v2.0_x1d.fits"
    )


def selected(row):
    return row["z_Spec_flag"] in ("A", "B", "C") and row["z_Spec"] >= 7


def pack(value):
    blob = json.dumps(value, allow_nan=False, separators=(",", ":")).encode()
    key = digest(blob)
    temp = cache / (key + ".tmp")
    temp.write_bytes(blob)
    temp.replace(cache / (key + ".json"))
    return key


def spectrum(file, obs):
    with fits.open(file) as h:
        assert int(h[0].header["TARGET"]) == obs["NIRSpec_ID"]
        table = h["EXTRACT5PIX1D"]
        assert table.columns["WAVELENGTH"].unit == "um"
        assert table.columns["FLUX"].unit == "erg s-1 cm-2 AA-1"
        wave = table.data["WAVELENGTH"]
        assert np.isfinite(wave).all() and (np.diff(wave) > 0).all()

        def value(x):
            return float(x) * 1e21 if np.isfinite(x) else None

        return [
            [float(w), value(v), value(s) if s > 0 else None]
            for w, v, s in zip(wave, table.data["FLUX"], table.data["FLUX_ERR"])
        ]


def prepare():
    inputs = json.loads(sources.read_text())
    with ThreadPoolExecutor(max_workers=3) as pool:
        assert dict(pool.map(fetch, inputs.items())) == inputs
    obs, prism, x, y, idx = records()
    result = []
    spec_count = 0
    names = [
        k[:-5] for k in prism.names if k.endswith("_flux") and k + "_err" in prism.names
    ]
    for i in idx:
        o = obs[i]
        uid = str(o["Unique_ID"])
        flag = str(o["z_Spec_flag"])
        z = float(o["z_Spec"])
        match = int(o["NIRCam_DR3_ID"])
        row = dict(
            key=uid,
            id=int(o["NIRSpec_ID"]),
            tier=str(o["TIER"]),
            match=match if match > 0 else None,
            ra=float(o["RA_TARG"]),
            dec=float(o["DEC_TARG"]),
            x=float(x[i] + 0.5),
            y=float(5249.5 - y[i]),
            z=z if z > 0 and flag != "E" else None,
            flag=flag,
            date=str(o["ObsDate"]),
            seconds=float(o["tExp_Prism"]),
        )
        lines = []
        for name in names:
            flux = float(prism[name + "_flux"][i])
            err = float(prism[name + "_flux_err"][i])
            if np.isfinite(flux) and np.isfinite(err) and err > 0 and flux / err >= 3:
                lines.append([name, flux, err])
        row["lines"] = sorted(lines, key=lambda line: -line[1] / line[2])
        if selected(o):
            file = uid + ".fits"
            assert inputs[file]["url"] == spectrum_url(o)
            row["samples"] = spectrum(base / file, o)
            row["url"] = inputs[file]["url"]
            spec_count += 1
        result.append(row)
    assert len({r["key"] for r in result}) == len(result) and spec_count == 61
    result.sort(key=lambda r: (-(r["z"] or 0), -r["seconds"]))
    report = dict(
        catalog=pack(result),
        targets=len(result),
        spectra=spec_count,
        flags={k: sum(r["flag"] == k for r in result) for k in "ABCDE"},
        samples=sum(len(r.get("samples", [])) for r in result),
        lineFits=sum(len(r["lines"]) for r in result),
        source=catalog,
        selection="JADES DR4 GOODS-S v1.2 target centers within the XDF 5250-square pixel grid. EXTRACT5PIX1D PRISM v2.0 for A/B/C at z >= 7. R100_5pix line fluxes with finite positive errors and S/N >= 3. Repeats retained by Unique_ID.",
    )
    Path("reports/jades.json").write_text(json.dumps(report, indent=2) + "\n")
    print(report)


if __name__ == "__main__":
    prepare()
