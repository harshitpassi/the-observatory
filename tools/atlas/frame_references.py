"""Pin independent ICRS, Galactic and light-cone references for the browser math."""

import json
from pathlib import Path
import numpy as np
import astropy.units as u
from astropy.coordinates import SkyCoord
from astropy.cosmology import FlatLambdaCDM
from des_sources import files, source

with source(*files[0]) as hd:
    t = hd[1].data
    sample = t[np.linspace(0, len(t) - 1, 100, dtype=int)]
    sky = SkyCoord(sample["ra"], sample["dec"], unit=u.deg).galactic
    stars = [
        [
            int(row["coadd_object_id"]),
            float(row["ra"]),
            float(row["dec"]),
            float(l),
            float(b),
        ]
        for row, l, b in zip(sample, sky.l.deg, sky.b.deg)
    ]

edge = SkyCoord(
    [0, 360, 359.9999999, 0.0000001, 180, 25],
    [90, -90, 0, 0, 89.999999, -89.999999],
    unit=u.deg,
)
bounds = np.column_stack(
    [edge.ra.deg, edge.dec.deg, edge.galactic.l.deg, edge.galactic.b.deg]
).tolist()
model = FlatLambdaCDM(H0=67.4, Om0=0.315, Tcmb0=2.7255, Neff=3.046, m_nu=0 * u.eV)
z = np.array([0, 0.001, 0.1, 0.22, 1, 3, 6, 10, 1100])
light = np.column_stack(
    [z, model.comoving_distance(z).value, model.lookback_time(z).value]
).tolist()
# Recover each displayed ray from its planar radius and position angle, then
# identify the matching NESTED microwave pixel, independent of the TS projection.
from astropy_healpix import HEALPix
from hashlib import sha256

origin = SkyCoord(l=209 * u.deg, b=-57 * u.deg, frame="galactic").icrs
grid = HEALPix(nside=128, order="nested")


def map_hash(width):
    y, x = np.mgrid[:400, :400]
    east, north = [(199.5 - a) * width / 400 for a in (x, y)]
    theta = 2 * np.arcsin(np.deg2rad(np.hypot(east, north)) / 2)
    sky = origin.directional_offset_by(
        np.arctan2(east, north) * u.rad, theta * u.rad
    ).galactic
    ids = grid.lonlat_to_healpix(sky.l, sky.b)
    return sha256(ids.astype("<u4").tobytes()).hexdigest()


out = Path("reports/frame-references.json")
out.write_text(
    json.dumps(
        dict(
            catalog=stars, edges=bounds, light=light, maps=[map_hash(40), map_hash(10)]
        ),
        indent=2,
    )
    + "\n"
)
