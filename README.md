# the-observatory
# the-observatory

A private Jupiter–Europa explorer. This repository currently contains the first chapter in development. No account or cloud service is required during playback.

## Run the prepared copy

Use Node 25.9 and npm 11 or compatible versions. From this directory run `npm start` and open http://127.0.0.1:4173. The server reads the built app and the current local cache. It binds only to IPv4 loopback. Rebuild with `npm run build` after editing.

## Prepare a clean checkout

Allow about 1 GB for dependencies, build output, the npm cache and chapter data, plus space for optional browser binaries. The two original map TIFFs are about 203 MiB together. The two photographs and four map derivatives use about 22 MiB. Keep these private, noncommercial local files out of Git. A fresh clone needs publisher access for setup.

```sh
npm ci
npm run data:maps
npm run data:sync -- --target Jupiter --target Europa
npm run data:review
npm run data:verify
npm run build
npm start
```

Run the same map and sync commands to retry failed downloads. Missing products must be reviewed if publisher checksums change. Never substitute an oblique photograph for a map. Review candidates with the printed links and metadata. After independently reviewing rights, dates, original JPEG dimensions and checksum, use `npm run data:review -- --import path/to/reviewed.json` with the schema exemplified by data/curated/frame.json. The import is an explicit human approval. Search results alone never enter the viewer.

## Controls

Enter plays the 75-second journey. Space pauses, J reverses, K stops and L plays. Drag to interrupt, wheel to zoom, F to recenter, H for controls, I for provenance and Escape to leave overlays. Use 1 for orbit or 2 for the observations viewer. In the viewer, double-click for native pixel size, drag to pan, or compare the original frames side by side. The photographs have no registered surface overlay. In Sources, Offline only suppresses automatic daily checks. Use the production server for Refresh now.

## Reproduce and test

```sh
npm run dev
npm run typecheck
npm test
npm run test:fixtures
PLAYWRIGHT_BROWSERS_PATH=.browsers npx playwright install chromium --only-shell
npm run test:e2e
npm run benchmark
```

Development uses Vite on loopback. Playwright writes local checkpoint JPEGs under reports. A browser launch failure is not a rendering pass. See STATUS.md for actual results. A WebGL2-capable browser is needed for 3D. If unavailable, use Observations.

The checked-in chapter vectors and orientation do not require Python to play. To rebuild them with JPL Horizons, the pinned NAIF kernels and Python 3.9, run the following in the project directory.

```sh
python3 -m venv .venv
source .venv/bin/activate
python3 -m pip install spiceypy==6.0.0 numpy==2.0.2
npm run ephemeris:build
```

## Scientific conventions

Geometric body-center states use barycentric ICRF km and km/s at ten-minute TDB spacing from 29 December 2023 to 5 January 2024. Row 716 fixes the scene. The chapter timeline moves the camera while astronomical time remains frozen. NAIF pck00011, gm_de440 and naif0012 supply body frames, radii, gravitational parameters and UTC conversion. Kernel hashes are pinned in tools/ephemeris/site.py. No extrapolation is allowed. Three.js vectors retain the right-handed IAU_EUROPA axes, +Z north and +Y at 90° east. The renderer constructs forward, right and up in this frame and subtracts the camera location before GPU projection.

Both maps run eastward from the zero meridian. The Jupiter map uses planetographic latitude and a SPICE rotation into IAU_JUPITER. OPAL cycle 30 rotation A is a historical three-filter display composite. The cycle notes describe 0 to +90 degrees, inconsistent with the full 3600 by 1800 product at ten pixels per degree. This build interprets the full raster as 90 N through 90 S, consistent with the Great Red Spot south of the equator. Independent landmark checks remain open. Jupiter uses an equatorial reference sphere. Europa uses an ellipsoid surface normal and a simplified ice foreground. Apparent light time, meter-scale local terrain and a registered Juno footprint are unavailable.

Publisher records, exact credits and processing metadata are in data/curated, public/cache/maps.json and reports. The NASA images are licensed for noncommercial use with attribution and share-alike conditions. Review each original before any redistribution. The Hubble OPAL data are from NASA/ESA HST, OPAL PI A. Simon, archived by STScI, operated by AURA under NASA contract NAS 5-26555, DOI 10.17909/T9G593.
