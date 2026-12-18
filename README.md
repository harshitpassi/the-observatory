# The Observatory

A private explorer from Europa to the cosmic web. The opening Jupiter–Europa chapter leads into a rotatable three-dimensional survey atlas. No account or cloud service is required during playback.

[Observable-universe specification](docs/OBSERVABLE-UNIVERSE.md) · [Coverage and source register](docs/coverage-register.json) · [Current implementation status](STATUS.md)

## Run the prepared copy

Use Node 25.9 and npm 11 or compatible versions. From this directory run `npm start` and open http://127.0.0.1:4173. The server reads the built app and the current local cache. It binds only to IPv4 loopback. Rebuild with `npm run build` after editing.

## Prepare a clean checkout

Allow at least 30 GB for dependencies, build output, the npm cache and chapter data, plus space for optional browser binaries. The two original map TIFFs are about 203 MiB together. The ten observations, four map derivatives and atlas data use about 40 MiB plus survey originals. Keep these private, noncommercial local files out of Git. A fresh clone needs publisher access for setup.

```sh
npm ci
npm run data:maps
npm run data:atlas
npm run data:quasars
npm run data:sky
npm run data:planck
npm run data:matched
npm run data:bands
npm run data:clusters
npm run data:cluster-maps
npm run data:field
npm run data:jades
npm run data:lens
npm run data:voids
npm run data:tracers
npm run data:des-space
npm run data:des
npm run data:des-cone
npm run ephemeris:month
npm run data:planets
npm run data:sync -- --target Jupiter --target Europa
npm run data:review
npm run data:verify
npm run build
npm start
```

Run the corresponding data command above to retry failed downloads. Missing products must be reviewed if publisher checksums change. Never substitute an oblique photograph for a map. Review candidates with the printed links and metadata. After independently reviewing rights, dates, original JPEG dimensions and checksum, use `npm run data:review -- --import path/to/reviewed.json` with the schema exemplified by data/curated/frame.json. The import is an explicit human approval. Search results alone never enter the viewer.

## Galaxy clusters

In Cosmic atlas choose Galaxy clusters, or open Shapley and choose Compare cluster measurements. Start at A3558. In Neighborhood switch from 60 to 15 Mpc and rotate the view to put depth on the vertical axis. Radius selects a sphere. Thickness selects a slab through the rotated sphere. The count includes the origin and uses both full catalogs regardless of search filters. Depth follows each entry's redshift in flat ΛCDM with H₀ = 70 km/s/Mpc and Ωₘ = 0.3. Peculiar velocities affect these positions. Membership and completeness cannot be inferred from the display.

The [MCXC catalog](https://doi.org/10.26093/cds/vizier.35340109) supplies 1,743 X-ray clusters. [Planck PSZ2](https://arxiv.org/abs/1502.01598) supplies 1,653 Sunyaev–Zeldovich detections, including 559 without positive redshift. Only the 2,837 positions with redshift enter 3D. Published MCXC identifiers link 551 detections to 550 distinct X-ray entries. Two identifications of J1248.7-4118 are retained. The 2,846 rows represent associations and single entries. Ten pairs exceed the display threshold |Δz| > 0.01. Check both redshifts before comparing mass proxies. The maximum redshift filter uses PSZ2 for linked rows.

Survey images uses Galactic tangent planes with nearest native HEALPix samples at NSIDE 2048. Click or use arrow keys on either image. The cursor samples a shared direction across channels. ROSAT uses the published count rate and positive exposure. The [Planck R2.02 Compton y maps](https://irsa.ipac.caltech.edu/data/Planck/release_2/all-sky-maps/ysz_index.html) use the intersection of M1 ≥ 0.999, M5 = 1 and the NILC mask. Colors use log scaling for ROSAT and inverse hyperbolic sine for y. Readouts preserve unclipped values. The beams differ, so pixel ratios would be misleading.

[ROSAT data](https://cade.irap.omp.eu/doku.php?id=rass) courtesy of D. Paradis and the Centre d’Analyse de Données Etendues (CADE), a service of IRAP-UPS/CNRS (Paradis et al. 2012, A&A 543, A103). Planck products are from ESA and the Planck Collaboration via NASA/IPAC IRSA. Catalog tables are from CDS VizieR. The map builder streams a 12.25 GB archive, retains about 2.82 GB of FITS originals including ROSAT and generates 384 two-channel tiles. To check all catalog centers independently, install astropy-healpix in the field environment and run `python tools/atlas/check_cluster_maps.py` there.

## Cosmic atlas

Press A or select Cosmic atlas to open the cosmic web. Scroll or use the logarithmic scale to travel from Jupiter’s moons past the solar system, stellar neighborhood, Milky Way and Local Group to a field spanning billions of light-years. Drag to rotate. Use the depth slider to isolate a thinner slice. Search with / or visit Shapley, Laniakea, Boötes or Eridanus directly. Select a measured star or galaxy for its catalog ID and distance evidence. Choose a planet and use View imagery for its reviewed NASA observation. Neptune opens a two-filter-set comparison. Escape returns to the chapter.

Markers are enlarged and distances in the orthographic atlas are shown as transverse spans. A 30-day JPL Horizons window covers 18 bodies around the chapter epoch. Playback stops at the data limits. Run `npm run atlas:solar` to regenerate that snapshot. The local star layer uses ESA Hipparcos positions at J1991.25 and parallax greater than 10 milliarcseconds. The disk is illustrative. McConnachie 2012 supplies nearby galaxy positions and heliocentric distances.

The wider volume uses the 2MASS Redshift Survey and two narrow strips of 2dFGRS spectroscopy. The flat model uses H₀ = 70 km/s/Mpc, Ωₘ = 0.3 and ΩΛ = 0.7. Radial comoving distance is inferred from redshift. Uncorrected local motions, selection limits and overlapping catalogs preclude treating the visualization as a volume-complete density measurement. Blue wedges mark the survey footprint. Void outlines are published spherical approximations, with no implied empty interiors. Laniakea marks our local region and Shapley uses Abell 3558 as an anchor. Read Data & limits and each destination’s source before interpreting the shapes.

The VizieR inputs and derived points remain local. `npm run data:atlas -- --refresh` downloads reviewed query URLs again. The query ledger in reports/atlas.json records the input and selected-row checksums, selection criteria and credits. `npm run inspect:atlas` generates nine atlas renders and a microwave map. On macOS with Command Line Tools, `npm run inspect:render` runs the chapter shader in offscreen OpenGL with a desktop GLSL wrapper and checks six projected diameters. These are separate from the Playwright interface checks.

## Controls

Enter plays the 75-second journey. Space pauses, J reverses, K stops and L plays. Drag to interrupt, wheel to zoom, F to recenter, H for controls, I for provenance and Escape to leave overlays. B exports a versioned camera bookmark. Sources restores JSON files or the latest local bookmark and offers a clean PNG and separate credit file. Use 1 for orbit or 2 for the observations viewer. In the viewer, double-click for native pixel size, drag to pan, or compare the original frames side by side. The photographs have no registered surface overlay. In Sources, Offline only suppresses automatic daily checks. Use the production server for Refresh now.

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

Publisher records, exact credits and processing metadata are in data/curated, public/cache/maps.json and reports. The two processed JunoCam frames have noncommercial attribution and share-alike terms. Other rights and credits are item-specific. Review each original before any redistribution. The Hubble OPAL data are from NASA/ESA HST, OPAL PI A. Simon, archived by STScI, operated by AURA under NASA contract NAS 5-26555, DOI 10.17909/T9G593.

## Explore the distant universe

Choose Quasars to inspect 39,623 SDSS DR16Q catalog entries with best available redshift 3 through 7. Adjust minimum redshift, rotate the survey and select a point for its J2000 coordinates, lookback time and comoving distance. The two lobes reflect the survey footprint and the inner gap reflects the redshift cut. Catalog redshifts can include outliers. The radial model assumes flat ΛCDM with H₀ = 70 km/s/Mpc, Ωₘ = 0.3, and no radiation term. Do not extrapolate it to last scattering.

Microwave sky opens NASA’s nine-year WMAP ILC map. Select a sky direction or use the arrow keys on the focused map. Contrast changes the palette only. Escape restores the atlas. The sky projection has angular coordinates, with no invented depth. See reports/quasars.json and reports/wmap.json for the release queries and checksums.

### Planck sky and angular power

Choose Planck ΔT, Q or U in Microwave sky. Pick any direction, then Inspect 10° field. The detail panel projects the nearest native pixel onto a tangent plane. Switch among the three layers to keep that field and cursor position. Confidence mask highlights accepted samples in blue. A missing measurement remains a gap even when the mask overlay is off.

The [ESA Planck PR3 SMICA FITS product](https://irsa.ipac.caltech.edu/data/Planck/release_3/all-sky-maps/previews/COM_CMB_IQU-smica_2048_R3.00_full/index.html) uses Galactic NESTED NSIDE 2048. The local cache stores non-inpainted I, Q and U as thermodynamic K with rejected samples replaced by NaN. The interface converts to µK. The original FITS retains INT_BEAM, POL_BEAM and the native HEALPix pixelization. No beam or pixel-window deconvolution is applied to this display. For the NSIDE 512 overview only, we average each group of 16 native samples if all pass the relevant mask. Q and U previews average local components without parallel transport and are unsuitable for quantitative spin analysis. The native view reads the original components. Temperature and polarization masks are confidence selections, not per-pixel error estimates. Avoid interpreting a noisy patch as a detection.

Angular power loads the [published Planck binned spectra](https://irsa.ipac.caltech.edu/data/Planck/release_3/ancillary-data/) independently of the displayed sky maps. TT uses R3.01, TE and EE use R3.02. Each row carries effective multipole, Dℓ, lower and upper errors, and fit in the same bin. Subtract fit shows signed residuals. This is a comparison with the release model. Compare missions provides a separate measurement using both spacecraft.

Run `npm run data:planck` with curl and the field Python environment to cache the 2.01 GB original and about 642 MB of derivatives. The builder checks source hashes and produces 192 tiles per native layer. `npm run data:verify` validates every tile, spectrum row and 128 directions per layer against original FITS records. The Astropy HEALPix references reuse the WMAP test directions at NSIDE 2048.

### Comparing WMAP and Planck

Open Microwave sky → Compare missions. Drag the split or enter Galactic coordinates. Planck − WMAP magnifies the difference by a factor of ten relative to the split view. Shared mask shows which directions survive. Cross-power compares the spacecraft at angular multipoles 2–17, approximately 90° to 10.6°. [NASA’s WMAP ILC documentation](https://lambda.gsfc.nasa.gov/product/wmap/dr5/ilc_map_info.html) cautions about foreground corrections on finer scales.

Run `npm run data:matched` after preparing both original maps. With a custom FIELD_PYTHON environment, install healpy 1.17.3 alongside the field dependencies. The default setup installs it automatically. Cached derivatives occupy about 1.6 MB. The procedure in tools/atlas/matched.py uses the following steps.

1. Transform the original nine-year WMAP ILC and Planck SMICA I_STOKES_INP in thermodynamic µK through ℓ 160 using HEALPix ring weights. Remove the monopole and dipole. Apply the ratio of target to input beam and pixel responses. The inputs use a nominal 1° Gaussian for WMAP and INT_BEAM for Planck. Both output maps have a 5° Gaussian beam and NSIDE 128 pixel window.
2. Keep a NESTED pixel only if all 16 WMAP children pass [KQ75](https://lambda.gsfc.nasa.gov/product/wmap/dr5/masks_get.html) and all 256 Planck children pass TMASK and TMASKINP. Inpainted samples serve as support during the full-sky convolution. Their influence can extend across mask boundaries. This comparison is separate from the non-inpainted native inspector.
3. Transform the two masked maps independently and compute the real cross-spectrum. The plotted quantity is ℓ(ℓ+1) times the masked Cℓ divided by 2π. Independent noise has zero expected cross contribution. The individual powers retain noise bias. Shared foregrounds, calibration uncertainty and effects of component separation remain. These are descriptive statistics without a detection significance.
4. Predict the same masked statistic from the [Planck base ΛCDM spectrum](https://irsa.ipac.caltech.edu/data/Planck/release_3/ancillary-data/). Apply the squared target response, multiply the resulting angular correlation function by the mask correlation function, then integrate against Legendre polynomials using Gauss–Legendre quadrature. Include mask multipoles through 177 for the truncated sky. The code checks the full-sky identity and the mean of 256 seeded Gaussian simulations. The shaded range shows the 16th–84th percentiles under that model, excluding instrumental systematics and noise.
5. `npm run data:verify` checks the input and output hashes, common footprint and statistics. tools/atlas/verify-matched.mjs separately recovers all three spectra by summing spherical harmonics over the saved pixel centers to within 0.0001 µK². It runs without healpy.



### WMAP frequencies, foregrounds and fit uncertainty

Open Microwave sky → Frequencies. Select a direction by clicking or by using the arrow keys on the map. The map and side panel follow that direction through each change of band or model. A band switch preserves the display range. The selected map clips its colors at the legend endpoints. The values in the panel retain the original dynamic range.

- [Observed sky](https://lambda.gsfc.nasa.gov/product/wmap/dr5/maps_band_smth_r9_i_9yr_get.html) shows the nine-year, one-degree-smoothed WMAP intensity maps in thermodynamic µK. The five nominal band centers are 23, 33, 41, 61 and 94 GHz. They include foregrounds. The figures are differential temperatures relative to the mission map zero level.
- [Maximum entropy foregrounds](https://lambda.gsfc.nasa.gov/product/wmap/dr5/mem_maps_info.html) provide synchrotron, free-free, spinning dust and thermal dust estimates in antenna µK at each frequency. The spinning dust panel also reports the fitted peak frequency. Components depend on template priors and spectral assumptions. Comparing absolute values to the thermodynamic maps requires bandpass and unit conversion.
- [MCMC fits](https://lambda.gsfc.nasa.gov/product/wmap/dr5/mcmc_maps_info.html) show the CMB temperature chain mean, maximum likelihood estimate and square root of the marginalized variance in thermodynamic µK. Models c, e, f and g use different foreground assumptions. The displayed standard deviation is conditional on each model. It cannot be transferred to the ILC, Planck or MEM maps. All nonzero processing flags and invalid variances exclude the pixel. Select an excluded model to see why.
- The three products retain their native Galactic NESTED HEALPix grids at NSIDE 512, 128 and 64 respectively. The same direction can cover different solid angles in these grids. No extra smoothing or interpolation is applied. The map renderer uses nearest pixels.

Run `npm run data:bands` to prepare 34 checksum-pinned original files and 30 local binary products. The builder and `npm run data:verify` check the original headers, source hashes and every derived file. Run `python tools/atlas/check_bands.py` in the field environment to compare all 20,643,840 stored values against an independent Astropy FITS read.

### Gravitational lensing in Abell 2744

Open **Cosmic atlas → Gravitational lens**. Select system 1.1 and compare the three cutouts. Each depicts a different light path from the same catalog source. Select **Apply model** and inspect the spread of the projected points. Try **JD1** to follow a z = 9.756 source into the cosmic timeline, then compare system 600.1 to see how a model can disagree with later observations. **Full field** shows the cluster environment. **Relative weight** reveals the varying Hubble footprint. Choose **Split view** to slide between Hubble and Webb without moving any catalog marker. Select **CATS v4.1** or **UNCOVER v2.0** independently of the detector. The common frame includes both sets of projected points. At source 600.1 the Hubble view lacks coverage. Switching to Webb reveals the surrounding sky. Selecting a mass model updates the inferred directions, magnification and parity while preserving the image selection and redshift.

The [Bergamini et al. 2023 machine-readable table 2](https://content.cld.iop.org/journals/0004-637X/952/1/84/revision1/apjacd643t2_mrt.txt) lists 149 positions grouped into 50 source IDs. Remove only the final image letter, preserving prefixes, knot numbers and JD1 capitalization. Distinct knots can belong to one galaxy. Of these positions, 121 carry a spectroscopic redshift with a quality flag. For the other 28, an adjustable trial redshift drives the model only. A redshift is attached to a catalog identification and does not imply that a spectrum was independently obtained at every position.

The [Hubble Frontier Fields v1.0 mosaics](https://archive.stsci.edu/pub/hlsp/frontier/abell2744/images/hst/v1.0/) supply F160W, F814W and F606W in red, green and blue. The display uses the 5,350 × 6,150 F814W grid with north up. PHOTFLAM and PHOTPLAM convert count rates to flux densities before a common asinh stretch. Display colors are illustrative. Positive weights gate support. The weight overview averages 5 × 5 pixels and saturates near twice the sampled positive median per band. The selected position uses the nearest native weight. Total mosaic exposure does not give the local exposure. The JPEG is unsuitable for photometry.

[UNCOVER DR2](https://jwst-uncover.github.io/DR2.html) contributes Webb NIRCam F444W, F356W and F277W in red, green and blue. All 149 catalog positions have positive weight in all three bands. This establishes coverage only. Native 40 mas science values are bilinearly resampled at the Hubble pixel centers, with a pixel-area conversion and the header calibration of 10 nJy per unit. The JPEG uses the common display stretch. The response functions, PSFs and bands differ. Direct color and brightness differences cannot by themselves establish variability. The Webb weight median uses positive samples in the enclosing crop.

The J2000 catalog coordinates are treated as ICRS on the imaging grids. Both mass grids specify FK5 J2000. The pipeline converts between these frames before sampling and projects angular shifts back through the detector WCS. Older builds used identical numeric coordinates in both systems. This revision changes the derived values slightly. The [UNCOVER v2.0 model](https://jwst-uncover.github.io/DR4.html#LensingMaps) uses the 100 mas best-fit maps by Furtak and Zitrin with the arcsecond deflection products. See [Furtak et al. 2023](https://academic.oup.com/mnras/article/523/3/4568/7187502) and [Price et al. 2025](https://ui.adsabs.harvard.edu/abs/2025ApJ...982...51P/abstract). We use lens redshift 0.308 for UNCOVER. The native z = 2 and z = 8 reference maps check its normalization. Each model has its own tangent point. Compare residuals within systems, since the origins of the source coordinates differ.

The [CATS v4.1 model](https://archive.stsci.edu/pub/hlsp/frontier/abell2744/models/cats/v4.1/) predates the image catalog. With lens redshift 0.3072, the flat H₀ = 70, Ωₘ = 0.3 cosmology gives q = Dₗₛ / Dₛ. The source position is the observed tangent-plane position minus q times the unscaled deflection. The slider interpolates this subtraction. The residual plot always shows the full projection relative to the mean. Its RMS is a source-plane diagnostic, distinct from an image-plane fit or statistical confidence interval. Signed magnification is the reciprocal of (1 − qκ)² − (qγ)². Its sign reports parity. Near critical curves the estimate is unstable. The two best-fit solutions illustrate dependence on the mass model. Neither supplies a posterior interval in this view.

Run `npm run data:lens` to acquire the pinned models, table, images and weights (about 3.7 GiB). The build compares predicted absolute magnification against the CATS z = 2 and z = 9 maps and UNCOVER z = 2 and z = 8 maps at all native pixels. Run `.venv-field/bin/python tools/field/check_lens.py` to audit record associations, positions, weights, model interpolation, grid registration and projection. With the prepared production site running, use `PLAYWRIGHT_BROWSERS_PATH=.browsers node tools/field/check-lens-browser.mjs` to visit every image with external requests blocked. The atlas keeps observations in their image plane and computes separate inferred directions. It does not reconstruct unlensed surface brightness.

### Eridanus and the Cold Spot

Select Eridanus supervoid → Inspect Cold Spot, or choose Compare missions → Cold Spot. Both paths use the [DES sightline](https://academic.oup.com/mnras/article/510/1/216/6468992) at Galactic longitude 209° and latitude −57°. The temperature map covers 44° across its center. Set an aperture from 1° to 20° to measure the cumulative mean over retained, equal-area HEALPix pixel centers. Slate gaps lack shared support. Try the [5° and 15° apertures](https://arxiv.org/abs/1405.1566) and the opposite direction. Locate on whole sky carries the field center into the split view.

The curves use the matched 5° maps described above. They measure temperature fluctuations, separate from galaxy density, and do not reproduce a wavelet detection statistic. Apertures overlap and the pixels are correlated. Neither the alignment with a foreground underdensity nor a comparison with a single opposite field establishes causality or statistical significance.

### Dark Energy Survey galaxies

Choose **DES galaxies** in the atlas to see a fixed 100,000-object preview. The slice control opens all positive-weight galaxies in one photometric redshift interval. Select any point or type `DES 363359377` into Search and press Enter. The ID index covers all 2,594,036 retained records. Each lookup reads one of 64 sorted index files and one full slice. The line through the selected object spans the published photo-z estimate plus or minus its reported error, converted to comoving distance in the atlas cosmology. It shows radial uncertainty. Distances inferred from colors can easily smear out small structures.

The [DES Year 3 redMaGiC release](https://des.ncsa.illinois.edu/releases/y3a2/Y3redmagic) supplies two luminous red galaxy selections. Teal marks the high-density sample above 0.5 L* from 0.15 to 0.65. Coral marks the brighter sample above 1 L* from 0.65 to 0.90. Each of the 30 intervals is open on the left and closed on the right. Marker brightness carries no luminosity information. Counts can change abruptly with selection, and no attempt is made to merge duplicates between surveys.

Choose **Eridanus supervoid → DES sightline** to compare surface densities with the rest of DES or with the 20°–30° annulus. Use the same cursor to inspect Planck and WMAP, resolve individual galaxies in the central 5°, or carry one back into 3D. The footprint uses the [joint Y3 mask](https://desdr-server.ncsa.illinois.edu/despublic/y3a2_files/redmagic/) at HEALPix NSIDE 4096 in RING order. Each pixel center contributes its solid angle multiplied by FRACGOOD. The Lambert equal-area map divides counts by usable area and the selected reference density. Cells with less than half a square degree of support are hidden in the density view. Exact angular separations determine the radial counts independently of the displayed grid.

At 5°, the additional comparison uses non-overlapping apertures on an equatorial HEALPix NSIDE 4 grid. Each is over 10° from the Cold Spot with at least 80% usable area. The gold line marks the observed density. The rank is descriptive. The counting bars propagate the sums of squared weights for the aperture and its disjoint reference. They omit sample variance, galaxy bias, correlated calibration errors and redshift migration. Four posterior draws illustrate sensitivity to redshift estimates, dropping draws outside the original selection. Equal weighting still excludes zero-weight rows. Below z = 0.15 this sample provides no constraint. These measurements alone cannot identify the matter profile or explain the microwave temperature.

For independent checks, run `.venv-field/bin/python tools/atlas/check_des_space.py` and `.venv-field/bin/python tools/atlas/check_des.py` after setup. The latter also requires `astropy-healpix==1.0.3` in the field environment. The first compares every packed position, redshift, uncertainty, weight, slice and search entry with FITS. The second recomputes mask areas, membership, map cells, comparison fields and photometric draws using independent spherical calculations.

## Run browser checks continuously

In a separate Terminal window in this trusted checkout, run `npm run test:watch` and leave it open. This runs all Playwright journeys once and repeats after source, fixture or test changes settle. It executes project code under your Terminal account. No administrator privileges or browser debugging port are needed. Leave port 5192 free. Stop with Control-C. Local results appear in reports/browser-watch.json and reports/browser-watch.log. If the browser is missing, run `PLAYWRIGHT_BROWSERS_PATH=.browsers npx playwright install chromium` once. To isolate the chapter use `npm run test:e2e -- --grep 'chapter$'`.

### Observable universe

Choose **Cosmic atlas → DES light cone** for the high-density DES Year 3 sample, 0.15 < z ≤ 0.65. The equal-area sky view and the distance wedge share one selection. The latter projects a strip of sky onto rotated longitude and comoving radius. The high-luminosity extension to z = 0.90 is available separately in the 3D atlas. See the [universe-scale review](docs/UNIVERSE-REVIEW.md) for reproducible measurements.

The build uses the [DES redMaGiC release](https://des.ncsa.illinois.edu/releases/y3a2/Y3redmagic), positive galaxy weights, the official fractional-area mask and 70,582,365 random positions. For each redshift slice the expected weighted count in a region equals its random count times the survey-wide sum of weights divided by the survey-wide random count. The unweighted option substitutes the raw count. The control compares two seeded random halves after normalizing for their totals. Pooling sums quantities before division. The footprint and minimum-support cuts always use unpooled cells. Photometric errors mix neighboring slices. Ratios describe the selected population only.

Choose **Cosmic atlas → Universe in 3D**. Drag the globe or focus it and use the arrow keys. Move the radius or redshift limit to see when the light at that distance was emitted. Narrow the slice and sweep its center through the volume. Click an observation, then choose **Follow this light** for the expansion timeline. **3D surveys** returns to the same orientation.

The six survey layers preserve both sky coordinates and use the horizon cosmology for all distances. The default view shows 346,746 records. Choosing all 30 DES slices brings the total to 2,840,782, including overlaps and repeated observations. Planck and WMAP show the far hemisphere at a matched 5° resolution. The foreground hemisphere is open. Dark masked directions, narrow beams and survey boundaries cannot establish a cosmic void. Apparent brightness depends on projection, sampling and depth.

From Cosmic atlas choose Observable universe. The outer circle is the particle horizon in a flat expanding model. The amber ring is photon last scattering. The dashed blue circle shows the present Hubble radius. Move the redshift slider to compare the time light spent traveling with the age of the universe when it left. Select a DR16Q point to set the slider from an observation. The diagram collapses declination and preserves right ascension and radial comoving distance. Gaps in the DR16Q projection reflect selection and sky coverage. The shell diagram has no physical boundary at its center or rim.

Select a quasar in the 3D atlas and choose Trace light through time to compare the same redshift across cosmologies. The horizon view uses rounded [Planck 2018 parameters](https://arxiv.org/abs/1807.06209), H₀ = 67.4 km/s/Mpc, Ωₘ = 0.315, T₀ = 2.7255 K and N_eff = 3.046. It approximates neutrinos as massless. The diagram uses z★ = 1089.92 as a reference epoch. This is a simplified background calculation. It does not fit the microwave data. The independent test reference uses Astropy FlatLambdaCDM with those same assumptions. The radial grid used for the point overlay is checked against the full integral.

### 3D survey performance

Run the production server, then run `PLAYWRIGHT_BROWSERS_PATH=.browsers node tools/atlas/benchmark-volume.mjs` in the project. The test moves a pointer continuously on animation frames. It times successive writes to the survey canvas. The report records the number of observations actually drawn during motion, and the test waits for the original count to return after release.

Three short baseline runs on the powered M4 Air measured median intervals of 33.3–33.4 ms with all 2,840,782 observations during rotation. The default selection measured 16.6–16.7 ms. The loaded full view now reuses the verified, seeded 100,000-record DES preview during pointer movement. The remainder of the survey layers stay unchanged. The full set returns at release. The preview label and count are visible throughout movement. A single redshift slice remains complete during rotation.

These are headless canvas timings. They exclude screen presentation, final refinement and the cost of first loading the surveys. They cannot establish a device-wide frame rate, thermal stability or GPU memory compliance.

### Hubble Ultra Deep Field

Open Cosmic atlas → Deep field. Click a catalog marker or use the source menu. The Hubble XDF display maps the 60 milliarcsecond ACS F775W, F606W and F435W images to red, green and blue with a nonlinear stretch. Coordinates use the native [XDF](https://archive.stsci.edu/hlsps/xdf/) WCS. Brightness in the display JPEG is unsuitable for photometry. A catalog position alone cannot establish that a visible neighbor is the counterpart. Read the HST association, exposure and redshift confidence.

Choose Oxygen doublet for source 1037. Select a line, inspect its measured spectrum and use the sample control for flux density and the square root of the released variance. The dashed line marks the fitted peak. The white dot marks the selected sample. Air wavelengths and vacuum rest wavelengths have different conventions. The distances use the published redshift. Trace light through time opens the radiation-aware cosmology and returns to the same field. Revised redshift compares the earlier identification of source 8213 with the DR2 result while keeping the DR2 measurements fixed.

The [MUSE HUDF DR2 archive](https://amused.univ-lyon1.fr/project/UDF/) provides the source and line tables, historical changes, reference spectrum and mosaic exposure map. See [Bacon et al.](https://arxiv.org/abs/2211.08493) for confidence classes, fitting and units. The footprint overlay marks positive exposure in the mosaic only. It cannot be used as a completeness correction. Sources from MXDF and UDF10 carry their individual depths. The displayed 10,166 fits include blends and components and must not be counted as separate galaxies or summed indiscriminately.

The field builder uses curl and Python 3.9–3.12. It installs the pinned dependencies into .venv-field on first use. Set FIELD_PYTHON to an existing compatible interpreter with those dependencies to skip installation. Six publisher products use about 345 MiB before conversion. Input URLs and SHA-256 digests are in tools/field/sources.json. Run npm run data:field before npm run build. The verification command checks input hashes, rendered derivatives and reference measurements.

### Webb and the early universe

Choose Deep field → JWST · infrared. The [JADES release](https://archive.stsci.edu/hlsp/jades) supplies NIRCam DR2 images and NIRSpec DR4 spectra. Switch between Hubble, Webb and Compare on either spectroscopy tab. Move the split while keeping the target coordinates fixed. The three Webb channels show F444W, F277W and F150W. They are independently stretched for visibility. Different wavelength response and resolution affect apparent brightness. A blue-gray patch marks missing or zero-valued contributors in the science images. This conservative display mask cannot measure exposure time or survey completeness.

NIRCam data use the same XDF grid for display. The builder reads selected SCI rows from the three MAST FITS files, about 3.15 GB in total, and samples four subpixels per output pixel. Keep this local cache for reproducible rebuilds. The range manifest pins every segment. The Align peaks control applies a translation to the comparison image only. The selected catalog stays on its own instrument grid. We fit 496 mutually nearest bright peaks and withheld 559 pairs in alternating spatial tiles. The median separation fell from 4.36 to 0.42 display pixels. This is a relative registration check with a selected sample. Morphology changes between filters and absolute coordinate errors still matter. See [Bacon et al. section 2](https://arxiv.org/abs/2211.08493) for the HST astrometry discussion. The readout uses the nearest original pixel in MJy/sr. A pixel includes background and noise and cannot replace calibrated aperture photometry.

The NIRSpec table includes all 1,984 observation records inside the XDF rectangle. Unique_ID preserves observing tier and target number. Repeated visits can share a DR3 NIRCam match. Such links are positional associations. Do not count records as unique galaxies. Grade A and B use robust line evidence, C includes breaks and weaker features, D is tentative and E has no spectroscopic redshift. Nonpositive values never receive an inferred distance. The local archive includes 61 five-pixel PRISM spectra for A–C observations at redshift 7 and above. The cursor uses the actual wavelength samples. The displayed one-sigma uncertainty comes from FLUX_ERR. Missing samples break the curve. The amber line is a prediction based on the published redshift. See the [release notes](https://archive.stsci.edu/hlsps/jades/hlsp_jades_readme.txt) for the full selection and extraction conventions.

Choose Trace light through time → Cosmic timeline to see how the modeled distance to a photon differs from that to its source. The source follows the expansion. The photon follows the radial light path that reaches us today. Both proper distances use the scale factor at each time. The timeline separates inferred elemental abundances before last scattering from light that can reach us directly. It does not attempt to simulate radiative transfer or predict how individual galaxies evolve.

### Rotating the galaxy survey

Open Cosmic atlas → Boötes Void → Check SDSS coverage. Alternatively, select any region under Void catalogs and choose Rotate density map. The map rotates an equatorial Cartesian slab about the Y axis through the selected center. Offset moves along the rotated normal. The dashed circle is the section of a reference sphere. The physical radius and three-dimensional count remain fixed as viewing geometry changes.

The worker bins the 194,124 in-mask VAST tracers on a 241 × 241 grid. Cells are 1.25, 2.5 or 5 h⁻¹ Mpc wide. Depth is 10, 30, 60 or 100 h⁻¹ Mpc. Each cell gets equal-volume depth samples every 2 h⁻¹ Mpc. The same separable Gaussian smooths counts and sampled coverage, with σ of 4, 8 or 16 h⁻¹ Mpc and padding to at least three σ. Uncorrected density divides by mean number density times full cell volume. Corrected density also divides by smoothed coverage. The central plane must be in the mask. The corrected view withholds values below 50% kernel coverage to limit edge amplification. This threshold is a display decision. The color scale clips at three times the mean. Counts are projected redshift-space galaxy counts with unit weights. Coverage is a numerical approximation and very narrow features can be missed.

Random control uses a fixed seed of 43107 to sample directions uniformly on the sphere and distances uniformly in cubed radius. Rejection against the same mask yields the same sample size as the in-mask observations. The control has counting noise. Compare the control with the corrected map to inspect how the footprint affects narrow slices. No density minimum is automatically labeled as a void.

The [Kirshner et al. sphere](https://articles.adsabs.harvard.edu/pdf/1987ApJ...314..493K) uses the [B1950 direction](https://simbad.harvard.edu/simbad/sim-id?Ident=NAME+Bootes+Void) transformed to ICRS, z = 15500/c and a radius of 31 h⁻¹ Mpc. Compare radial profiles shows the twelve shells against each closest VAST center. The [Eridanus model](https://arxiv.org/abs/1405.1566) uses the Cold Spot direction and independently adjustable z = 0.22 ± 0.03 and radius 220 ± 50 h⁻¹ Mpc. The sky separation bound subtracts a conservative cell extent from the angular distance to every occupied mask cell center. The uncertainty controls are sensitivity checks. A distance overlap cannot establish common sky coverage.

Run `.venv-field/bin/python tools/atlas/check_density.py` to check the named directions and distance model with Astropy, compare 12 shell counts and independently reconstruct five projections and 40 weighted samples with SciPy.

### Measuring galaxy density around voids

Under Cosmic atlas → Void catalogs, choose Explore galaxy density. The points span an adjustable slab while outlines show the central plane. Click a point or locate a galaxy by NSAID. For example, 93 is in VIDE rows 87 and 314 and has no REVOLVER assignment. Selecting a link moves the center of the profile. Changing the slab alone leaves the spherical measurement unchanged.

The [NASA-Sloan Atlas v1_0_1](https://www.sdss4.org/dr16/manga/manga-target-selection/nsa/) supplies positions and redshifts for the 194,125 published [VAST DR7](https://doi.org/10.5281/zenodo.11043278) tracer IDs. The builder joins by NSAID. Both methods share the same galaxy-to-zone table. Source zone assignments give the smallest and largest void IDs, with −1 for no assignment. The interface adds one to source void IDs to match the displayed row numbers. There are 22,136 galaxies with distinct smallest and largest VIDE assignments.

The [VAST mask lookup](https://github.com/DESI-UR/VAST/blob/v1.3.0/python/vast/voidfinder/_voidfinder_cython_find_next.pyx#L275-L280) truncates signed declination before adding 90. The equatorial cell therefore covers two degrees. Each angular weight integrates cos(dec) over its actual width. The redshift conversion uses flat ΛCDM with Ωₘ = 0.315 and H₀ = 100h km/s/Mpc. NSAID 599182 lies 0.00025 h⁻¹ Mpc beyond the released cutoff under this integration. It remains visible and is excluded from counts and mean density. All other tracers contribute with unit weight. No extra completeness or velocity correction is applied.

Each profile uses twelve spherical shells out to three effective radii. Full-shell ratios divide by mean density times geometric volume. Corrected ratios use the portion inside the mask. Individual shells use 8,192 seeded uniform draws and a one-sigma Poisson score interval. Corrections below 20% coverage are withheld. Stacks sum all counts and usable volumes before division, using 2,048 scrambled Sobol samples per shell and 512 whole-center bootstrap replicates. Intervals are descriptive. Overlapping volumes share galaxies, and neither estimate accounts for all survey systematics or cosmic variance.

Run `npm run data:tracers` after `npm run data:voids`. This downloads a 2.46 GB FITS file and builds a local 26 MiB galaxy file. The browser loads it on demand. The verifier rebuilds the joins and six stacks using the field Python dependencies. Run `.venv-field/bin/python tools/atlas/check_tracers.py` for the independent Astropy comparison of positions, mask decisions and shell counts, with 65,536 Sobol points per test shell.

### Comparing cosmic voids

Open Cosmic atlas → Void catalogs. The [VAST v1.3.1 release](https://doi.org/10.5281/zenodo.11043278) by Kelly Douglass, Dahlia Veyrat and Segev BenZvi supplies three Planck 2018 interpretations of SDSS DR7 to redshift 0.114. The local JSON conversion, sectional views and edge filter adapt the original catalogs under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/). See the [published methods](https://doi.org/10.3847/1538-4365/acabcf).

The slice uses equatorial Cartesian coordinates and comoving h⁻¹ Mpc. VoidFinder uses the union of measured catalog sphere sections. A maximal sphere is the published reference center. V² VIDE and REVOLVER are represented by equal-volume spheres around reported centers, so their silhouettes are approximate. Changing methods chooses the nearest center in three dimensions. These are alternative definitions of the same survey volume, and counts cannot be added.

The released VoidFinder one-degree angular mask and radial limits bound both rendering and picking. The mask applies only to this comparison. It does not establish coverage for 2MRS, 2dFGRS or DR16Q. Excluding boundaries removes VoidFinder flags 1 and 2 and V² records above the 10 percent boundary-area threshold. The import reads fixed byte ranges of the hash-pinned mask without executing a pickle deserializer.
