"""Read only the necessary SCI rows from the MAST JADES GOODS-S products."""

from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
from hashlib import sha256
from subprocess import run
import json

base = Path(".originals/jades")
base.mkdir(exist_ok=True, parents=True)
bands = ["f150w", "f277w", "f444w"]
url = "https://archive.stsci.edu/hlsps/jades/dr2/goods-s/images/hlsp_jades_jwst_nircam_goods-s-deep_{}_v2.0_drz.fits"
first = 13188
height = 10504
stride = 25000 * 4
offset = 46080


def fetch(job):
    name, source, start, length, expected = job
    dest = base / name
    if dest.exists() and dest.stat().st_size == length:
        digest = sha256(dest.read_bytes()).hexdigest()
        if expected and digest != expected:
            raise ValueError("Corrupt " + name)
        return digest
    partial = dest.with_suffix(dest.suffix + ".part")
    headers = dest.with_suffix(dest.suffix + ".headers")
    interval = f"{start}-{start+length-1}"
    run(
        [
            "curl",
            "-fsSL",
            "--retry",
            "4",
            "--max-time",
            "300",
            "--max-filesize",
            str(length),
            "-D",
            str(headers),
            "-r",
            interval,
            source,
            "-o",
            str(partial),
        ],
        check=True,
    )
    if (
        "content-range: bytes " + interval + "/" not in headers.read_text().lower()
        or partial.stat().st_size != length
    ):
        raise ValueError("Invalid HTTP range")
    digest = sha256(partial.read_bytes()).hexdigest()
    if expected and digest != expected:
        raise ValueError("Changed archive " + name)
    partial.replace(dest)
    headers.unlink()
    print(name, flush=True)
    return digest


def download(expected):
    jobs = []
    for b in bands:
        jobs.append((b + ".head", url.format(b), 0, 57600, expected.get(b + ".head")))
    for i in range(0, height, 400):
        for b in bands:
            name = b + ".rows" + str(i)
            jobs.append(
                (
                    name,
                    url.format(b),
                    offset + (first + i) * stride,
                    min(400, height - i) * stride,
                    expected.get(name),
                )
            )
    if expected and set(expected) != {j[0] for j in jobs}:
        raise ValueError("Input set mismatch")
    with ThreadPoolExecutor(max_workers=5) as pool:
        results = list(pool.map(fetch, jobs))
    return {j[0]: v for j, v in zip(jobs, results)}
