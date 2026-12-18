# Observatory status · 18 December 2026

## Current build

Run `npm start` in the project and open http://127.0.0.1:4173. The journey opens on a JunoCam frame. Press A or use Cosmic atlas to open the cosmic web, then choose Quasars or Microwave sky. No remote service is required after setup.

## Universe-scale build

- SDSS DR16Q supplies 39,623 records at catalog redshift 3 through 7. The distance and lookback integrator agrees with five independent Astropy references to within 0.002 Mpc and 0.00001 Gyr. No additional quality cuts were applied.
- NASA WMAP nine-year ILC DR5 supplies 3,145,728 pixels. The binary was compared with the original FITS data and 128 independent HEALPix directions. The view is a foreground-reduced reconstruction. Small-scale features require caution.
- The 2MRS pilot partitions 43,107 rows into 194 verified tiles with a 2,695-row preview. A validated angular mask, completeness corrections, more redshift coverage, deep fields, and CMB uncertainty layers are pending. Universe-scale acceptance comes before expanded local work.
- The current Playwright suite has three journeys. The current sandbox cannot register Chromium’s Mach service. Browser results below apply to earlier builds. Run the foreground watcher described in README.md for current browser verification.

## Scientific data and verification

- Real NASA Image and Video Library sync examined two pages per target. JunoCam PIA21392 and PIA25334 were reviewed for private use. The Jupiter map is Hubble OPAL cycle 30 rotation A. The Europa map is the USGS Galileo/Voyager 500 m mosaic. Both original TIFFs, four derivatives and two photos passed checksum and metadata checks. See reports/source-coverage.json, Jupiter.md and Europa.md. The candidate feed is not exhaustive.
- JPL Horizons vectors and pinned NAIF kernels place the camera at 76° W, latitude 0°, 1.7 m above the ellipsoid at 2024-01-02 23:18:50.816 UTC. Jupiter’s center sits at 16.31° elevation. Its equatorial diameter is 12.31°, or 24.97 lunar diameters using the epoch’s geocentric Moon distance. The greatest withheld Europa–Jupiter position residual was 0.000686 km over 504 midpoint checks. See reports/geometry.json.
- Offscreen macOS OpenGL 4.1 ran the chapter fragment shader with a desktop GLSL wrapper. At 300,000, 480,000 and 667,000 km, 50° and 65° horizontal fields, all six 1440 × 900 diameter readings were within 0.28% of the analytic projection. See reports/projection.json. The shader-only views also showed the anti-Jovian sky with Jupiter occluded. These checks do not measure browser frame rates.
- The atlas contains a geometric 18-body snapshot. An ESA Hipparcos subset supplies 22,951 star records. McConnachie supplies 101 nearby objects. The 2MRS layer contains 43,107 galaxies and the 2dFGRS layer adds 160,579 quality-filtered spectra. They overlap and have different selection functions. The map uses inferred comoving distances and explicitly marks schematic, historical and model layers. Query URLs, credits, criteria and hashes are in reports/atlas.json.
- The 2dF footprint is two limited sky strips. Its edges do not establish a void. Boötes and Eridanus outlines indicate approximate spherical fits. Shapley is anchored at A3558, and Laniakea is centered on the local viewpoint. This build does not trace gravitational basin boundaries.

## Commands and evidence

- Ran npm ci, npm run typecheck, npm test, npm run build, npm start, npm run data:maps, npm run data:sync -- --target Jupiter --target Europa, npm run data:atlas and npm run data:verify. The server smoke check fetched JS, CSS, maps, frames and the atlas, rejected a cross-origin refresh and denied Git configuration access.
- Generated the reference states with node tools/ephemeris/build.mjs, Python and spiceypy running tools/ephemeris/site.py, npx tsx tools/ephemeris/check.ts and node tools/atlas/solar.mjs. The observed Horizons API version was 1.2.
- Ran npm run inspect:render and npm run inspect:atlas. The latter writes eight local canvas renders. npm test ran 19 checks covering geometry, ranking, retry and interruption behavior, depth-aware picking and simulated DOM navigation. Playwright must launch from an environment allowing macOS Mach service registration. The original browser journey test passed from Terminal. Inspected the 5, 16, 35, 41, 55 and 65 second images and takeover. Fixed a ruler overlap, the foreground streak and a missing label for Europa.
- Terminal Playwright passed the expanded atlas test, including all eight captured views and keyboard search for Boötes. The expanded chapter run timed out after reloading on Europa and pressing 2. Its failure snapshot still showed the surface. The keyboard listener now installs during layout, before paint, and the browser check explicitly verifies shortcut readiness and viewer entry. The immediate-after-restore simulated DOM regression passes. The chapter rerun passed in Terminal and produced the side-by-side comparison image. The later expansion to ten observations has passed simulated UI tests and asset verification. It has not received another visual browser pass.
- Ran npm run data:planets for eight additional NASA Photojournal products. Each core planet has a reviewed item. See reports/planetary-observations.json. Voyager 2 PIA01492 is dated to August 1989 using the publisher’s interval before the encounter and NASA’s Voyager 2 mission timeline. The Mars mosaic and Neptune haze composite have no verified exposure dates here. The eight products are manually reviewed, not an automated freshness survey.

## Open gates

- Actual M4 hardware budgets remain unmeasured. Run npm run benchmark on power. Check context restoration, long-session memory and both aspect ratios. Independent OPAL latitude/landmark review is pending. The shader uses simplified lighting, single-level residency and illustrative terrain.
- The atlas now interpolates 18 JPL trajectories over 30 days. Planet chapters remain incomplete. Outstanding work includes additional planet maps, mission-specific feeds and complete reconciliation, additional chapters, tiling and cache eviction, the solar mass experiment and scenario tools. Keep the overall project open.
