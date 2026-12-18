"""Independent screen orientation, depth and HEALPix references for the 3D surveys."""

import json
from pathlib import Path
import astropy.units as u
from astropy.coordinates import SkyCoord
from astropy.cosmology import FlatLambdaCDM
from astropy_healpix import HEALPix
import numpy as np

model = FlatLambdaCDM(H0=67.4, Om0=0.315, Tcmb0=2.7255, Neff=3.046, m_nu=0 * u.eV)
grid = HEALPix(nside=128, order="nested", frame="galactic")
rows = []
for yaw, pitch in [(-35, 23), (178, -74), (85, 89.99), (320, -0.1)]:
    origin = SkyCoord(yaw, pitch, unit="deg")
    frame = origin.skyoffset_frame()
    for ra, dec, z in [
        (48.3, -20.44, 0.201),
        (0.005, 78.5, 3.11111),
        (53.1, -27.8, 13.2),
        (282, -65, 0.0137),
    ]:
        sky = SkyCoord(ra, dec, unit="deg")
        depth, x, y = sky.transform_to(frame).cartesian.xyz.value
        radius = model.comoving_distance(z).value
        v = SkyCoord(-abs(depth), x, y, frame=frame, representation_type="cartesian")
        rows.append(
            dict(
                yaw=yaw,
                pitch=pitch,
                ra=ra,
                dec=dec,
                z=z,
                right=x,
                up=y,
                depth=depth,
                radius=radius,
                pixel=int(grid.skycoord_to_healpix(sky)),
                back=int(grid.skycoord_to_healpix(v.icrs)),
            )
        )
Path("reports/volume-references.json").write_text(json.dumps(rows, indent=2) + "\n")
