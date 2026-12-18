"""Register the Bergamini 2023 image catalog, HFF images and CATS v4.1 lens maps."""

import base64, hashlib, io, json, subprocess, sys
from pathlib import Path
import numpy as np
from astropy.cosmology import FlatLambdaCDM
from astropy.io import fits
from astropy.wcs import WCS
from astropy.coordinates import SkyCoord
from scipy.ndimage import map_coordinates
from PIL import Image

root = Path(".originals/lens")
cache = Path("public/cache")
verify = "--verify" in sys.argv
cosmo = FlatLambdaCDM(H0=70, Om0=0.3)
webb = Path(".originals/uncover")


def digest(p):
    h = hashlib.sha256()
    with p.open("rb") as f:
        for block in iter(lambda: f.read(4194304), b""):
            h.update(block)
    return h.hexdigest()


def fetch(row, folder=root):
    url = row["url"]
    folder.mkdir(exist_ok=True, parents=True)
    p = folder / row.get("name", url.split("/")[-1])
    if not p.exists() and not verify:
        temp = p.with_suffix(".download")
        subprocess.run(
            ["curl", "-fsSL", "--retry", "3", "-o", str(temp), url], check=True
        )
        assert digest(temp) == row["sha256"]
        temp.replace(p)
    assert digest(p) == row["sha256"], p
    return p


def store(blob, ext):
    key = hashlib.sha256(blob).hexdigest()
    p = cache / (key + "." + ext)
    if verify:
        assert digest(p) == key
    elif not p.exists() or digest(p) != key:
        temp = p.with_suffix(".part")
        temp.write_bytes(blob)
        temp.replace(p)
    return key


def save_image(data, ext):
    out = io.BytesIO()
    Image.fromarray(data).save(
        out, "JPEG" if ext == "jpg" else "PNG", quality=95, subsampling=0
    )
    return store(out.getvalue(), ext)


def parse(path):
    rows = []
    for line in path.read_text().splitlines()[53:]:
        id = line[:7].strip()
        rows.append(
            dict(
                id=id,
                source=id[:-1],
                flag=line[8].strip(),
                ra=float(line[10:18]),
                dec=float(line[19:29]),
                qp=int(line[30]),
                z=float(line[32:37]) if line[32:37].strip() else None,
                qf=int(line[38]) if line[38].strip() else None,
                region=line[40:45].strip(),
            )
        )
    assert len(rows) == len(set(r["id"] for r in rows)) == 149
    groups = set(r["source"] for r in rows)
    assert len(groups) == 50
    for key in groups:
        group = [r for r in rows if r["source"] == key]
        assert len(group) >= 2 and len(set(r["z"] for r in group)) == 1
    assert sum(r["z"] is not None for r in rows) == 121
    return rows


def model(rows, ref, uncover=False):
    zl = 0.308 if uncover else 0.3072
    side = 4561 if uncover else 2000

    def load(key):
        p = (
            next(webb.glob("*_" + key + ".fits.gz"))
            if uncover
            else next(root.glob("*_cats_v4.1_" + key + ".fits"))
        )
        return fits.getdata(p), WCS(fits.getheader(p))

    k, lens = load("kappa")
    coords = np.array([[r["ra"], r["dec"]] for r in rows])
    # The HFF mosaic is ICRS. Both mass grids declare FK5, equinox J2000.
    assert (
        ref.wcs.radesys == "ICRS"
        and lens.wcs.radesys == "FK5"
        and lens.wcs.equinox == 2000
    )
    observed = SkyCoord(coords[:, 0], coords[:, 1], unit="deg", frame="icrs")
    xy = np.column_stack(lens.world_to_pixel(observed))
    fk5 = np.column_stack([observed.fk5.ra.deg, observed.fk5.dec.deg])
    points = ref.all_world2pix(coords, 0)
    assert np.all((xy > 0) & (xy < side - 1))
    np.testing.assert_allclose(ref.all_pix2world(points, 0), coords, atol=1e-9, rtol=0)
    # Native model coordinates in arcsec, increasing west and north.
    offsets = (
        (xy + 1 - lens.wcs.crpix) * np.abs(lens.pixel_scale_matrix.diagonal()) * 3600
    )
    arrays = []
    for name in ["x-arcsec-deflect", "y-arcsec-deflect", "kappa", "gamma"]:
        field, w = load(name)
        assert field.shape == (side, side)
        np.testing.assert_allclose(w.all_world2pix(fk5, 0), xy, atol=1e-7)
        arrays.append(field)
    values = np.stack(
        [map_coordinates(v, xy.T[::-1], order=1, output=float) for v in arrays], axis=1
    )
    unit_shift = xy - values[:, :2] / (
        3600 * np.abs(lens.pixel_scale_matrix.diagonal())
    )
    delta = (
        np.column_stack(ref.world_to_pixel(lens.pixel_to_world(*unit_shift.T))) - points
    )
    for row, (x, y), (u, v), (ax, ay, kappa, gamma), (dx, dy) in zip(
        rows, points, offsets, values, delta
    ):
        row.update(
            x=x + 0.5,
            y=6149.5 - y,
            dx=dx,
            dy=-dy,
            u=u,
            v=v,
            ax=ax,
            ay=ay,
            kappa=kappa,
            gamma=gamma,
        )
    # Compare reconstructed magnification against independent released redshift planes.
    checks = {}
    for z in [2, 8 if uncover else 9]:
        q = 1 - cosmo.comoving_distance(zl).value / cosmo.comoving_distance(z).value
        m, w = load("z0" + str(z) + "-magnif")
        np.testing.assert_allclose(w.all_world2pix(fk5, 0), xy, atol=1e-7)
        inverse = abs(
            (1 - q * k.astype(float)) ** 2 - (q * arrays[3].astype(float)) ** 2
        )
        errors = abs(m * inverse - 1)
        median, p95 = np.percentile(errors, [50, 95])
        assert median < 0.0001 and p95 < 0.001
        checks[str(z)] = dict(median=float(median), p95=float(p95), pixels=int(m.size))
    y, x = np.mgrid[:984, :856]
    world = ref.pixel_to_world((x + 0.5) * 6.25 - 0.5, 6149.5 - (y + 0.5) * 6.25)
    grid = lens.world_to_pixel(world)
    assert all((a > 0).all() and (a < side - 1).all() for a in grid)
    kg = np.stack(
        [map_coordinates(a, grid[::-1], order=1) for a in arrays[2:]], axis=-1
    ).astype("<f4")
    assert np.isfinite(kg).all()
    key = store(json.dumps(base64.b64encode(kg.tobytes()).decode()).encode(), "json")
    return dict(
        key=key,
        width=856,
        height=984,
        checks=checks,
        zl=zl,
        center=lens.wcs.crval.tolist(),
    )


def pictures(rows, ref):
    h, w = 6150, 5350
    colors = np.zeros((h, w, 3), np.uint8)
    depth = np.zeros((h // 5, w // 5, 3), np.uint8)
    bands = []
    # Quantitative weights remain separate from the visual asinh stretch.
    for j, band in enumerate(["f160w", "f814w", "f606w"]):

        def load(kind):
            p = next(root.glob("*_" + band + "_v1.0_" + kind + ".fits"))
            header = fits.getheader(p)
            return fits.getdata(p), WCS(header), header

        a, frame, hdr = load("drz")
        weight, weightFrame, _ = load("wht")
        assert a.shape == weight.shape == (h, w)
        test = [[0, 0], [w - 1, h - 1], [w / 2, h / 2]]
        np.testing.assert_allclose(
            frame.all_pix2world(test, 0),
            weightFrame.all_pix2world(test, 0),
            atol=1e-10,
            rtol=0,
        )
        sample = weight[::10, ::10]
        med = float(np.median(sample[sample > 0]))
        factor = hdr["PHOTFLAM"] * hdr["PHOTPLAM"] ** 2 / 2.99792458e18 * 1e32
        bands.append(
            dict(
                name=band.upper(),
                median=med,
                exposure=hdr["EXPTIME"],
                nJyPerRate=factor,
            )
        )
        for row in rows:
            px, py = frame.all_world2pix(row["ra"], row["dec"], 0)
            x, y = int(round(float(px))), int(round(float(py)))
            row.setdefault("weights", []).append(
                float(weight[y, x]) if 0 <= y < h and 0 <= x < w else 0.0
            )
        # Use the WCS transform at every pixel via its affine TAN-plane mapping.
        np.testing.assert_allclose(frame.wcs.crval, ref.wcs.crval, rtol=0, atol=1e-10)
        matrix = np.linalg.solve(frame.pixel_scale_matrix, ref.pixel_scale_matrix)
        for start in range(0, h, 150):
            y, x = np.mgrid[start : start + 150, :w]
            native = (
                matrix
                @ np.array(
                    [x.ravel() + 1 - ref.wcs.crpix[0], h - y.ravel() - ref.wcs.crpix[1]]
                )
                + frame.wcs.crpix[:, None]
                - 1
            )
            grid = native[::-1].reshape(2, 150, w)
            signal = map_coordinates(a, grid, order=1)
            wt = map_coordinates(weight, grid, order=0)
            ok = (wt > 0) & np.isfinite(signal)
            light = np.arcsinh(np.where(ok, signal * factor, 0).clip(0) / 1.8) * 55
            colors[start : start + 150, :, j] = np.clip(light, 0, 255).astype(np.uint8)
            d = wt.reshape(30, 5, w // 5, 5).mean((1, 3))
            depth[start // 5 : start // 5 + 30, :, j] = np.clip(
                d / med * 128, 0, 255
            ).astype(np.uint8)
    return dict(
        image=save_image(colors, "jpg"),
        depth=save_image(depth, "png"),
        bands=bands,
        width=w,
        height=h,
    )


def main():
    root.mkdir(exist_ok=True, parents=True)
    cache.mkdir(exist_ok=True, parents=True)
    sources = json.loads(Path("tools/field/lens-sources.json").read_text())
    files = [fetch(row) for row in sources]
    rows = parse(files[0])
    ref = WCS(fits.getheader(next(root.glob("*_f814w_v1.0_drz.fits"))))
    lens = model(rows, ref)
    extra = json.loads(Path("tools/field/uncover-model.json").read_text())
    for item in extra:
        fetch(item, webb)
    alternate = [dict(id=r["id"], ra=r["ra"], dec=r["dec"]) for r in rows]
    other = model(alternate, ref, True)
    for row, alt in zip(rows, alternate):
        assert row["id"] == alt["id"]
        row["uncover"] = {
            k: alt[k] for k in ["u", "v", "ax", "ay", "dx", "dy", "kappa", "gamma"]
        }
    images = pictures(rows, ref)
    data = dict(rows=rows, model=lens, uncover=other, **images)
    key = store(
        json.dumps(data, separators=(",", ":"), allow_nan=False).encode(), "json"
    )
    report = dict(
        key=key,
        sources=sources + extra,
        uncover=other,
        images=len(rows),
        groups=len(set(r["source"] for r in rows)),
        spectroscopic=sum(r["z"] is not None for r in rows),
        model=lens,
        **images
    )
    p = Path("reports/lens.json")
    if verify:
        assert json.loads(p.read_text()) == report
    else:
        p.write_text(json.dumps(report, indent=2) + "\n")
    print("Abell 2744", len(rows), "images", report["groups"], "sources", key)


if __name__ == "__main__":
    main()
