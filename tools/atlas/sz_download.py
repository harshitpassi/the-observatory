"""Stream the IRSA archive, keeping only the y maps and their masks."""

import subprocess, tarfile, shutil
from pathlib import Path

url = "https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/maps/component-maps/foregrounds/COM_CompMap_Compton-SZMap_R2.02.tgz"
root = Path(".originals/clusters")
root.mkdir(exist_ok=True, parents=True)
wanted = {
    "masks": "COM_CompMap_Compton-SZMap-masks_2048_R2.01.fits",
    "milca": "milca_ymaps.fits",
    "nilc": "nilc_ymaps.fits",
}
process = subprocess.Popen(
    ["curl", "--fail", "--silent", "--show-error", url], stdout=subprocess.PIPE
)
try:
    with tarfile.open(fileobj=process.stdout, mode="r|gz", bufsize=2**20) as tar:
        for item in tar:
            if not item.isfile():
                continue
            print(item.name, item.size, flush=True)
            for key in sorted(wanted):
                if item.name != "COM_CompMap_YSZ_R2.02/" + wanted[key]:
                    continue
                path = root / (key + ".fits")
                with tar.extractfile(item) as source, path.with_suffix(".tmp").open(
                    "wb"
                ) as target:
                    shutil.copyfileobj(source, target, 2**20)
                path.with_suffix(".tmp").replace(path)
                del wanted[key]
            if not wanted:
                break
finally:
    process.terminate()
    process.wait()
if wanted:
    raise RuntimeError(wanted)
