"""DES Y3 high-density redMaGiC survey light cone in equal solid angle cells."""

from pathlib import Path
import json
import numpy as np
import healpy as hp
from des_sources import source, save, sources, verify, files, zbin

mask = (
    "y3_gold_2.2.1_RING_joint_redmagic_v0.5.1_wide_maglim_v2.2_mask.fits",
    "59c14451510f819001ddee8e02a235bcbc1ddd307c8187c3a1b2fd87b773ffc3",
)
randoms = [
    (
        "y3a2_gold2.2.1_redmagic_highdens_randoms.fits",
        "1e92091f8d4a7d28a91f80524009bed86b89e1e691421c31ded183c96d64a6ec",
    ),
]
width, height = 140, 84
n = width * height
center = (20.0, -38.0)
rad = np.pi / 180
d = center[1] * rad


def pixels(ra, dec):
    t = (ra - center[0]) * rad
    b = dec * rad
    x = np.cos(b) * np.cos(t)
    y = np.cos(b) * np.sin(t)
    z = np.sin(b)
    lon = np.arctan2(y, x * np.cos(d) + z * np.sin(d)) / rad
    sine = (z * np.cos(d) - x * np.sin(d)) / rad
    ix = np.floor(width / 2 - lon).astype(int)
    iy = np.floor(height / 2 - sine).astype(int)
    assert (
        (ix >= 0).all()
        and (ix < width).all()
        and (iy >= 0).all()
        and (iy < height).all()
    )
    return iy * width + ix


def chunks(table):
    for offset in range(0, len(table), 500000):
        yield table[offset : offset + 500000]


def footprint():
    field = np.zeros(n)
    valid = np.zeros(hp.nside2npix(4096), dtype=bool)
    with source(*mask) as hd:
        assert hd[1].header["NEST"] == 0 and hd[1].header["NSIDE"] == 4096
        for t in chunks(hd[1].data):
            idx = t["HPIX"].astype(np.int64)
            valid[idx] = t["FRACGOOD"] > 0
            r, b = hp.pix2ang(4096, idx, lonlat=True)
            field += np.bincount(pixels(r, b), weights=t["FRACGOOD"], minlength=n)
    field *= hp.nside2pixarea(4096, degrees=True)
    assert abs(field.sum() - 4143.17379676) < 1e-6
    return field, valid


def catalog(index, valid):
    first, stop = [(0, 20), (20, 30)][index]
    size = (stop - first) * n
    count = np.zeros(size, np.int64)
    weight = np.zeros(size)
    squares = np.zeros(size)
    example = np.full(size, 2**32, np.int64)
    control = np.zeros((2, size), np.int64)

    def coords(t, z):
        a, b = t["ra"], t["dec"]
        assert valid[hp.ang2pix(4096, a, b, lonlat=True)].all()
        i = zbin(z)
        assert (i >= first).all() and (i < stop).all()
        return (i - first) * n + pixels(a, b)

    with source(*files[index]) as hd:
        for part in chunks(hd[1].data):
            t = part[part["weight"] > 0]
            ids = coords(t, t["zredmagic"])
            w = t["weight"].astype(float)
            count += np.bincount(ids, minlength=size)
            weight += np.bincount(ids, weights=w, minlength=size)
            squares += np.bincount(ids, weights=w * w, minlength=size)
            np.minimum.at(example, ids, t["coadd_object_id"])
    # Split the official random catalog without using positions or galaxy counts.
    rng = np.random.default_rng(4073 + index)
    with source(*randoms[index]) as hd:
        rows = len(hd[1].data)
        for t in chunks(hd[1].data):
            ids = coords(t, t["z"])
            halves = rng.integers(0, 2, size=len(t))
            control += np.bincount(ids + size * halves, minlength=2 * size).reshape(
                2, size
            )
    assert control.sum() == rows
    print(
        "DES sample", index, int(count.sum()), "galaxies", rows, "randoms", flush=True
    )
    example[count == 0] = 0
    slices = []
    for i in range(stop - first):
        section = slice(i * n, (i + 1) * n)
        values = [a[section] for a in (count, weight, squares, *control, example)]
        total = [float(v.sum()) for v in values[:5]]
        active = np.flatnonzero(values[0] + values[3] + values[4])
        columns = [active.tolist()] + [v[active].round(7).tolist() for v in values]
        slices.append(dict(totals=total, columns=columns))
    return slices


def main():
    area, valid = footprint()
    result = catalog(0, valid)
    galaxies = sum(int(r["totals"][0]) for r in result)
    total = sum(int(r["totals"][3] + r["totals"][4]) for r in result)
    assert galaxies == 1774405 and total == 70582365
    data = dict(
        width=width,
        height=height,
        center=list(center),
        area=area.round(7).tolist(),
        slices=result,
    )
    key = save(data)
    report = dict(
        key=key,
        sources=sources,
        width=width,
        height=height,
        center=list(center),
        bands=len(result),
        galaxies=galaxies,
        randoms=total,
        area=round(area.sum(), 7),
    )
    dest = Path("reports/des-cone.json")
    if verify:
        assert json.loads(dest.read_text()) == report
    else:
        dest.write_text(json.dumps(report, indent=2) + "\n")
    print(key, total, flush=True)


if __name__ == "__main__":
    main()
