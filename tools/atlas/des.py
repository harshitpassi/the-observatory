"""DES Y3 high-density redMaGiC clustering sample in the Cold Spot direction."""

from pathlib import Path
import json
import numpy as np
import astropy.units as u
from astropy.coordinates import SkyCoord
import healpy as hp
from scipy.spatial import cKDTree

from des_sources import source, save, files, sources, verify, bands, zbin

# Local equatorial basis about the ICRS direction of the Galactic Cold Spot.
origin = SkyCoord(209 * u.deg, -57 * u.deg, frame="galactic").icrs
a = origin.ra.rad
b = origin.dec.rad
radii = np.array([2, 5, 10, 15, 20, 30])
# Lambert azimuthal equal area. Each grid square has 1 square degree of solid angle.
n = 40


# Fixed sky grid chosen before examining counts. NSIDE 4 centers are >12 degrees apart.
candidates = np.arange(hp.nside2npix(4))
centers = np.array(hp.pix2vec(4, candidates)).T
tree = cKDTree(centers)
chord = 2 * np.sin(np.deg2rad(2.5))
assert tree.query(centers, k=2)[0][:, 1].min() > 2 * chord


def controls(ra, dec):
    return tree.query(hp.ang2vec(ra, dec, lonlat=True), distance_upper_bound=chord)[1]


def project(ra, dec):
    t = np.deg2rad(ra) - a
    d = np.deg2rad(dec)
    x = np.cos(d) * np.cos(t)
    z = np.sin(d)
    cosangle = np.clip(x * np.cos(b) + z * np.sin(b), -1, 1)
    theta = np.degrees(np.arccos(cosangle))
    scale = 180 / np.pi * np.sqrt(2 / (1 + cosangle))
    col = np.floor(n / 2 - scale * np.cos(d) * np.sin(t)).astype(int)
    row = np.floor(n / 2 - scale * (z * np.cos(b) - x * np.sin(b))).astype(int)
    cell = np.where(
        (col >= 0) & (col < n) & (row >= 0) & (row < n), row * n + col, n * n
    )
    return theta, cell


def regions(theta):
    return np.searchsorted(radii, theta, side="left")


def binned(theta, z, weights):
    j = regions(theta) * bands + zbin(z)
    valid = (z > 0.15) & (z <= 0.9)
    return np.bincount(
        j[valid], weights=weights[valid], minlength=(len(radii) + 1) * bands
    ).reshape(-1, bands)


def aperture(theta, z, w):
    return dict(
        count=binned(theta, z, np.ones(len(w))).astype(int).tolist(),
        sum=binned(theta, z, w).round(7).tolist(),
        squares=binned(theta, z, w * w).round(7).tolist(),
    )


def galaxy():
    with source(*files[0]) as hd, source(*files[1]) as high:
        assert len(hd[1].data) == 1836491 and len(high[1].data) == 850028
        t = np.concatenate([np.asarray(hd[1].data), np.asarray(high[1].data)])
        z = t["zredmagic"].astype(float)
        w = t["weight"].astype(float)
        assert np.all(np.isfinite(w) & (w >= 0))
        assert np.all((z > 0.15) & (z <= 0.9))
        assert np.all(
            np.abs(
                np.clip(
                    z,
                    np.array([0.15, 0.35, 0.5, 0.65, 0.8])[t["bin_number"] - 1],
                    np.array([0.35, 0.5, 0.65, 0.8, 0.9])[t["bin_number"] - 1],
                )
                - z
            )
            < 1e-6
        )
        theta, cell = project(t["ra"], t["dec"])
        assert np.isfinite(theta).all()
        active = w > 0
        inside = active & (theta <= 5)
        # Preserve integer source IDs and native redshift draws for every selected object.
        details = [
            [
                int(t["coadd_object_id"][i]),
                float(t["ra"][i]),
                float(t["dec"][i]),
                float(z[i]),
                round(float(t["zredmagic_e"][i]), 7),
                round(float(w[i]), 7),
                round(float(t["mag_z"][i]), 5),
                round(float(t["lum_z"][i]), 5),
                *[round(float(t["zredmagic_samp_" + str(k)][i]), 7) for k in range(4)],
            ]
            for i in np.flatnonzero(inside)
        ]
        assert len(set(g[0] for g in details)) == len(details)
        details.sort(key=lambda row: row[3])
        grid = (n * n + 1) * zbin(z) + cell

        def maps(weights):
            return (
                np.bincount(grid, weights=weights, minlength=bands * (n * n + 1))
                .reshape(bands, -1)[:, :-1]
                .round(6)
                .tolist()
            )

        draws = []
        for i in range(4):
            alt = t["zredmagic_samp_" + str(i)].astype(float)
            # Keep the two luminosity selections separate under redshift perturbations.
            same = (alt <= 0.65) == (z <= 0.65)
            draws.append(binned(theta, alt, w * same).round(6).tolist())
        print(
            "DES positive weights",
            int(active.sum()),
            "central 5 degrees",
            len(details),
            flush=True,
        )
        fields = controls(t["ra"], t["dec"])

        def field_counts(weights):
            return np.bincount(
                fields * bands + zbin(z),
                weights=weights,
                minlength=(len(centers) + 1) * bands,
            ).reshape(-1, bands)[:-1]

        return dict(
            controlSum=field_counts(w),
            controlCount=field_counts(active.astype(float)),
            rows=len(t),
            positive=int(active.sum()),
            summary=aperture(theta[active], z[active], w[active]),
            draws=draws,
            weighted=maps(w),
            counts=maps(active.astype(float)),
            objects=details,
        )


def mask():
    areas = np.zeros(len(radii) + 1)
    cells = np.zeros(n * n + 1)
    fieldArea = np.zeros(len(centers) + 1)
    with source(
        "y3_gold_2.2.1_RING_joint_redmagic_v0.5.1_wide_maglim_v2.2_mask.fits",
        "59c14451510f819001ddee8e02a235bcbc1ddd307c8187c3a1b2fd87b773ffc3",
    ) as hd:
        t = hd[1].data
        assert hd[1].header["NSIDE"] == 4096 and hd[1].header["NEST"] == 0
        assert len(t) == 20416530
        for start in range(0, len(t), 500000):
            sub = t[start : start + 500000]
            ra, dec = hp.pix2ang(
                4096, sub["HPIX"].astype(np.int64), nest=False, lonlat=True
            )
            th, cell = project(ra, dec)
            f = sub["FRACGOOD"].astype(float)
            assert np.all((f >= 0) & (f <= 1))
            weight = f * hp.nside2pixarea(4096, degrees=True)
            fieldArea += np.bincount(
                controls(ra, dec), weights=weight, minlength=len(fieldArea)
            )
            cells += np.bincount(cell, weights=weight, minlength=len(cells))
            areas += np.bincount(regions(th), weights=weight, minlength=len(areas))
    print("DES effective area", areas.sum(), areas, flush=True)
    return dict(
        fieldArea=fieldArea[:-1],
        area=areas.round(7).tolist(),
        pixels=cells[:-1].round(6).tolist(),
    )


def main():
    g = galaxy()
    m = mask()
    area = m.pop("fieldArea")
    weighted = g.pop("controlSum")
    counts = g.pop("controlCount")
    ra, dec = hp.pix2ang(4, candidates, lonlat=True)
    angle, _ = project(ra, dec)
    size = 2 * np.pi * (1 - np.cos(np.deg2rad(5))) * (180 / np.pi) ** 2
    keep = np.flatnonzero((angle > 10) & (area >= 0.8 * size))
    fields = [
        dict(
            id=int(i),
            ra=float(ra[i]),
            dec=float(dec[i]),
            area=round(float(area[i]), 7),
            sum=weighted[i].round(7).tolist(),
            count=counts[i].astype(int).tolist(),
        )
        for i in keep
    ]
    print("Disjoint comparison fields", len(fields), flush=True)
    data = dict(**g, **m, fields=fields)
    key = save(data)
    report = dict(
        sources=sources,
        sha256=key,
        side=n,
        bands=bands,
        radii=radii.tolist(),
        ra=origin.ra.deg,
        dec=origin.dec.deg,
        rows=g["rows"],
        positive=g["positive"],
        central=len(g["objects"]),
        controls=len(fields),
        area=round(sum(m["area"]), 5),
    )
    path = Path("reports/des.json")
    if verify:
        assert json.loads(path.read_text()) == report
    elif not path.exists() or json.loads(path.read_text()) != report:
        path.write_text(json.dumps(report, indent=2) + "\n")


if __name__ == "__main__":
    main()
