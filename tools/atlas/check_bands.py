import json
from astropy.io import fits
import numpy as np

d = json.load(open("reports/bands.json"))


def source(name):
    return fits.getdata(".originals/bands/" + name + "_9yr_v5.fits")


def load(key):
    return np.fromfile("public/cache/planck/" + key + ".bin", dtype="<f4")


checked = 0
for b in d["bands"]:
    s = fits.getdata(
        ".originals/bands/wmap_band_smth_imap_r9_9yr_" + b["name"] + "_v5.fits"
    )
    np.testing.assert_array_equal(s["TEMPERATURE"], load(b["observed"]))
    checked += len(s)
    for kind, key in zip(d["components"], b["foreground"]):
        s = source("wmap_" + b["name"] + "_mem_" + kind)
        np.testing.assert_array_equal(s["TEMPERATURE"], load(key))
        checked += len(s)
np.testing.assert_array_equal(
    source("wmap_mem_spinning_dust_peak_frequency")["FREQUENCY"], load(d["peak"])
)
checked += len(load(d["peak"]))
for m in d["models"]:
    name = "wmap_mcmc_" + m["id"]
    t = source(name + "_cmb_temp")
    f = source(name + "_flag")["FLAG"]
    maps = load(m["hash"]).reshape((4, -1))
    np.testing.assert_array_equal(f, maps[3])
    clean = f == 0
    assert np.isnan(maps[:3, ~clean]).all()
    for j, k in enumerate(("MEAN", "VARIANCE", "BESTFIT")):
        values = t[k][clean]
        if j == 1:
            values = np.sqrt(values)
        np.testing.assert_array_equal((values * 1000).astype("<f4"), maps[j, clean])
    checked += maps.size
print(checked, "values checked against Astropy FITS columns")
