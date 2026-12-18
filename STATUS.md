# Observatory status · 18 December 2026

## Implemented and checked

- Initial chapter timeline, drag interruption, local resume, free orbit, latitude-zero longitude control, horizontal field of view, angular ruler and Moon overlay. Sources and original-resolution comparison viewer are available.
- Real NASA sync examined two pages for each target. Reviewed JunoCam frames PIA21392 and PIA25334 are cached. Hubble OPAL 2024a and USGS Europa maps have pinned original and derivative checksums. See reports/source-coverage.json, Jupiter.md and Europa.md. Candidate results are not comprehensive coverage.
- In the user repository, npm ci, npm run typecheck, npm test (six checks including two simulated DOM tests), npm run data:verify, npm run build and npm start succeeded. The loopback smoke check fetched both frames, both high-resolution maps, JS and CSS, rejected a refresh without an origin and denied access to Git configuration.
- Data preparation used npm run data:maps and npm run data:sync -- --target Jupiter --target Europa. Vector generation ran node tools/ephemeris/build.mjs, followed by Python with spiceypy on tools/ephemeris/site.py. The observed Horizons response version was 1.2. The parser also accepts 1.3 and checks sample shape. See reports/geometry.json for npx tsx tools/ephemeris/check.ts results.
- At 76° W, 0° latitude, eye 1.7 m, 2024-01-02 23:18:50.816 UTC, the center elevation is 16.31° and diameter 12.31°. This equals 24.97 lunar diameters at the epoch. The largest Jupiter–Europa withheld sample residual was 0.000686 km over 504 odd samples with 20-minute knots.

## Open gates

- Next run npm run test:e2e in an environment permitting browser startup. Chrome and Playwright Chromium aborted during sandboxed startup. Chromium recorded Mach bootstrap permission denial. Firefox and WebKit also exited before loading the page. No browser screenshots, measured frame times, GPU residency or warm launch figures are available. Inspect the five requested views including the extra 65-second comparison, test browser context restoration and run npm run benchmark on powered M4 hardware.
- Visually inspect map seams, poles, exposure, the horizon and observer takeover. Verify the OPAL latitude interpretation against independent landmarks. The analytical ray test does not validate actual rendered pixels. Original map previews were inspected. The current display uses a single full texture per globe, approximate shading and illustrative ice.
- Pending work includes the complete source adapter and resilience suite, automatic historical reconciliation, 5 GB cache eviction, tile streaming, richer navigation, bookmarks and exports, full solar system, additional chapters and laboratory. M1 is not fully accepted. M2 and M3 remain open.
