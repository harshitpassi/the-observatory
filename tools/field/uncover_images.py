"""Register UNCOVER DR2 NIRCam image and weight mosaics to the HFF lens viewer."""

import gzip, json
from pathlib import Path
import numpy as np
from astropy.io import fits
from astropy.wcs import WCS
from scipy.ndimage import map_coordinates
from lens import fetch, webb, root, verify, save_image, parse, cache, store


def window(path, bounds):
    # Stream only the native rows intersecting the registered field.
    with gzip.open(path) as stream:
        header = fits.Header.fromfile(stream)
        assert (
            header["BITPIX"] == -32
            and header.get("BSCALE", 1) == 1
            and header.get("BZERO", 0) == 0
        )
        w = header["NAXIS1"]
        x0, x1, y0, y1 = bounds
        assert 0 <= x0 < x1 <= w and 0 <= y0 < y1 <= header["NAXIS2"]
        stream.seek(stream.tell() + y0 * w * 4)
        image = np.empty((y1 - y0, x1 - x0), dtype=np.float32)
        for y in range(0, len(image), 256):
            n = min(256, len(image) - y)
            image[y : y + n] = np.frombuffer(stream.read(w * n * 4), ">f4").reshape(
                n, w
            )[:, x0:x1]
    return image, WCS(header), header


def main():
    sources = json.loads(Path("tools/field/uncover-images.json").read_text())
    paths = [fetch(row, webb) for row in sources]
    rows = parse(next(root.glob("*mrt.txt")))
    ref = WCS(fits.getheader(next(root.glob("*f814w*v1.0_drz.fits"))))
    with gzip.open(paths[0]) as stream:
        frame = WCS(fits.Header.fromfile(stream))
    assert frame.wcs.radesys == ref.wcs.radesys == "ICRS"
    h, w = 6150, 5350
    # Exact pixel-center reprojection lookup. Cache a single grid over all six maps.
    edges = np.array([[0, 0], [w - 1, 0], [0, h - 1], [w - 1, h - 1]])
    corners = frame.all_world2pix(ref.all_pix2world(edges, 0), 0)
    x0, y0 = np.floor(corners.min(0)).astype(int) - 4
    x1, y1 = np.ceil(corners.max(0)).astype(int) + 5
    bounds = x0, x1, y0, y1
    coordinates = np.empty((2, h, w), np.float32)
    for start in range(0, h, 150):
        y, x = np.mgrid[start : start + 150, :w]
        xx, yy = frame.all_world2pix(*ref.all_pix2world(x, h - 1 - y, 0), 0)
        coordinates[:, start : start + 150] = [yy - y0, xx - x0]
    rgb = np.zeros((h, w, 3), np.uint8)
    depth = np.zeros((h // 5, w // 5, 3), np.uint8)
    bands = []
    weights = {r["id"]: [] for r in rows}
    for j, band in enumerate(["f444w", "f356w", "f277w"]):

        def read(kind):
            path = next(p for p in paths if band in p.name and kind in p.name)
            image, wcs, hdr = window(path, bounds)
            np.testing.assert_allclose(
                wcs.all_world2pix(ref.all_pix2world(edges, 0), 0),
                corners,
                atol=1e-6,
                rtol=0,
            )
            return image, hdr

        a, hdr = read("sci")
        wt, _ = read("wht")
        assert np.isclose(hdr["PHOTFNU"], 1e-8, atol=0)
        sample = wt[::10, ::10]
        med = float(np.median(sample[sample > 0]))
        for row in rows:
            xx, yy = frame.all_world2pix(row["ra"], row["dec"], 0)
            weights[row["id"]].append(
                float(wt[int(np.rint(yy)) - y0, int(np.rint(xx)) - x0])
            )
        factor = (
            hdr["PHOTFNU"]
            * 1e9
            * abs(
                np.linalg.det(ref.pixel_scale_matrix)
                / np.linalg.det(frame.pixel_scale_matrix)
            )
        )
        bands.append(
            dict(
                name=band.upper(),
                median=med,
                exposure=hdr["EXPTIME"],
                nJyPerRate=factor,
            )
        )
        for start in range(0, h, 150):
            grid = coordinates[:, start : start + 150]
            signal = map_coordinates(a, grid, order=1)
            weight = map_coordinates(wt, grid, order=0)
            ok = (weight > 0) & np.isfinite(signal)
            light = np.arcsinh(np.where(ok, signal * factor, 0).clip(0) / 1.8) * 55
            rgb[start : start + 150, :, j] = np.clip(light, 0, 255).astype(np.uint8)
            d = weight.reshape(30, 5, w // 5, 5).mean((1, 3))
            depth[start // 5 : start // 5 + 30, :, j] = np.clip(
                d / med * 128, 0, 255
            ).astype(np.uint8)
        print(band, "supported", sum(v[-1] > 0 for v in weights.values()), flush=True)
        del a, wt, sample
    data = dict(
        weights=weights,
        bands=bands,
        image=save_image(rgb, "jpg"),
        depth=save_image(depth, "png"),
    )
    key = store(
        json.dumps(data, separators=(",", ":"), allow_nan=False).encode(), "json"
    )
    report = dict(
        key=key,
        sources=sources,
        bands=bands,
        image=data["image"],
        depth=data["depth"],
        coverage=(np.array(list(weights.values())) > 0).sum(axis=0).tolist(),
    )
    p = Path("reports/uncover.json")
    if verify:
        assert json.loads(p.read_text()) == report
    else:
        p.write_text(json.dumps(report, indent=2) + "\n")
    print("UNCOVER", key)


if __name__ == "__main__":
    main()
