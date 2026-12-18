"""Reproject a three-band JADES DR2 cutout onto the HST XDF grid.

Use the SCI surface-brightness planes. No source photometry is estimated
from the stretched composite. Zero-padded areas are conservatively flagged.
"""

import io
import json
from pathlib import Path
import warnings
import numpy as np
from PIL import Image
from astropy.io import fits
from astropy.wcs import WCS, FITSFixedWarning
from jades_ranges import bands, base, first, height, download, url
from jades_catalog import cache, digest, pack

n = 5250


def store(array, kind):
    buf = io.BytesIO()
    Image.fromarray(array).save(buf, format=kind, quality=95, subsampling=0)
    data = buf.getvalue()
    key = digest(data)
    ext = "jpg" if kind == "JPEG" else "png"
    temp = cache / (key + ".tmp")
    temp.write_bytes(data)
    temp.replace(cache / (key + "." + ext))
    return key


def header(band):
    # Read the two complete header blocks without opening a truncated HDU.
    with (base / (band + ".head")).open("rb") as f:
        fits.Header.fromfile(f)
        h = fits.Header.fromfile(f)
        assert f.tell() == 46080
    assert h["EXTNAME"] == "SCI" and h["BUNIT"] == "MJy/sr" and h["BITPIX"] == -32
    assert (h["NAXIS1"], h["NAXIS2"]) == (25000, 27700)
    with warnings.catch_warnings():
        warnings.simplefilter("ignore", FITSFixedWarning)
        return WCS(h, naxis=2)


def data(band):
    # Keep only intersecting columns in RAM. Exact big-endian float32 samples.
    strip = np.empty((height, 10506), dtype="f4")
    for j in range(0, height, 400):
        src = np.memmap(base / f"{band}.rows{j}", dtype=">f4", mode="r").reshape(
            -1, 25000
        )
        strip[j : j + len(src)] = src[:, 2453:12959]
    return strip


def render():
    download(json.loads(Path("tools/field/jades-ranges.json").read_text()))
    hst = WCS(fits.getheader(next(Path(".originals/hudf").glob("*606w*sci.fits"))))
    grids = [header(b) for b in bands]
    gx, gy = np.meshgrid(np.linspace(-0.5, n - 0.5, 19), np.linspace(-0.5, n - 0.5, 19))
    world = hst.all_pix2world(gx, gy, 0)
    checks = [w.all_world2pix(*world, 0) for w in grids]
    assert max(np.max(np.abs(np.array(v) - checks[0])) for v in checks) < 1e-5
    # For each display pixel integrate four equal subcells using the nearest
    # native sample at each subcell center. WCS corner checks bound local scale.
    w = grids[0]
    xs, ys = checks[0]
    assert (
        xs.min() > 2453
        and xs.max() < 12958
        and ys.min() > first
        and ys.max() < first + height - 1
    )
    scale_x = np.median(np.diff(xs, axis=1)) * 18 / n
    scale_y = np.median(np.diff(ys, axis=0)) * 18 / n
    assert abs(scale_x - 2) < 0.001 and abs(scale_y - 2) < 0.001
    # Interpolate a dense grid of native pixel centers, with an independent
    # direct WCS check of every catalog target and 4096 random sky positions.
    control = np.linspace(0, n - 1, 65)
    grid = w.all_world2pix(*hst.all_pix2world(*np.meshgrid(control, control), 0), 0)

    def coords(x, y):
        a = x * 64 / (n - 1)
        b = y * 64 / (n - 1)
        i = np.minimum(a.astype(int), 63)
        j = np.minimum(b.astype(int), 63)
        dx = a - i
        dy = b - j
        return tuple(
            (v[j, i] * (1 - dx) + v[j, i + 1] * dx) * (1 - dy)
            + (v[j + 1, i] * (1 - dx) + v[j + 1, i + 1] * dx) * dy
            for v in grid
        )

    report = json.loads(Path("reports/jades.json").read_text())
    targets = json.loads((cache / (report["catalog"] + ".json")).read_bytes())
    tx = np.array([v["x"] - 0.5 for v in targets])
    ty = np.array([n - 0.5 - v["y"] for v in targets])
    ra = np.array([v["ra"] for v in targets])
    dec = np.array([v["dec"] for v in targets])
    ax, ay = w.all_world2pix(ra, dec, 0)
    px, py = coords(tx, ty)
    err = np.max(np.hypot(px - ax, py - ay))
    rng = np.random.default_rng(1210)
    xx, yy = rng.uniform(0, n - 1, (2, 4096))
    bx, by = w.all_world2pix(*hst.all_pix2world(xx, yy, 0), 0)
    cx, cy = coords(xx, yy)
    err = max(err, np.max(np.hypot(cx - bx, cy - by)))
    assert err < 1e-4
    rgb = np.zeros((n, n, 3), dtype=np.uint8)
    support = np.zeros((n, n), dtype=np.uint8)
    samples = {}
    for c, band in enumerate(bands):
        arr = data(band)
        for k, t in enumerate(targets):
            v = float(arr[round(ay[k]) - first, round(ax[k]) - 2453])
            samples.setdefault(t["key"], []).append(
                v if np.isfinite(v) and v != 0 else None
            )
        for j in range(0, n, 128):
            x, y = np.meshgrid(np.arange(n), n - 1 - np.arange(j, min(n, j + 128)))
            u, v = coords(x, y)
            u -= 2453
            v -= first
            total = np.zeros_like(x, dtype="f4")
            valid = np.ones_like(x, dtype=bool)
            for sx, sy in [(-1, -1), (-1, 1), (1, -1), (1, 1)]:
                part = arr[
                    np.rint(v + sy * scale_y / 4).astype(int),
                    np.rint(u + sx * scale_x / 4).astype(int),
                ]
                valid &= np.isfinite(part) & (part != 0)
                total += part
            support[j : j + len(x)] |= valid.astype("u1") << c
            rgb[j : j + len(x), :, 2 - c] = np.clip(
                np.arcsinh(np.where(valid, total, 0) * [25, 23, 20][c]) * 52 + 4, 0, 255
            )
        del arr
    # Separate validity mask keeps missing sky distinct from faint regions.
    missing = support != 7
    rgb[missing] = 0
    image = store(rgb, "JPEG")
    alpha = np.zeros((n, n, 4), dtype=np.uint8)
    alpha[missing] = [37, 49, 63, 255]
    mask = store(alpha, "PNG")
    record = dict(
        image=image,
        missing=mask,
        brightness=pack(samples),
        size=n,
        sources=[url.format(b) for b in bands],
        validPixels=int(np.sum(~missing)),
        targetCount=len(targets),
        maxInterpolationErrorPixels=float(err),
        recipe="JADES DR2 SCI, 4 subpixel samples per HST pixel. Reject zero or nonfinite contributors. F444W/F277W/F150W as RGB with asinh display. Surface brightness at nearest original pixel in MJy/sr, no aperture or background correction.",
    )
    Path("reports/nircam.json").write_text(json.dumps(record, indent=2) + "\n")
    print(record)


if __name__ == "__main__":
    render()
