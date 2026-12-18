# The Observatory | From Europa to the observable universe

**Product and scientific implementation specification · v1.0 · 18 December 2026**
Proposed extension to the original Observatory brief. Baseline commit `26a6667`. Requirements below describe future work unless explicitly identified as existing. [Coverage register](coverage-register.json)

## 1. What the finished experience should do

Start beside Europa. Pull out until Jupiter is a dot, then until the Sun is one star among thousands. Follow the Milky Way into the Local Group. Turn a slice of the galaxy distribution edge-on to find a wall. Follow the light from a distant galaxy back in time. Finish on the oldest light we can map across the sky.

At any point, select something and ask **What is it? How do we know? How far away and how long ago? What could change this interpretation?** Each answer must lead back to a measurement, a published analysis, or an explicit statement of uncertainty.

The ambition is a definitive, continuously maintained guide to the evidence. A complete physical census is impossible. Dust hides stars, faint galaxies escape detection, surveys cover different areas, and light from beyond our observable horizon has never reached us. The product must make these limits as discoverable as the objects themselves.

**Release promise.** A visitor can traverse every scale, explore the full sky in at least one measured band with its masks, inspect representative objects from every required class, compare competing measurements, and reproduce the view offline. Each release states exactly which public datasets it covers. No release may claim to contain every physical object.

## 2. What we inherit

Retain the local-first M4 MacBook Air target, silent launch, real JunoCam opening, existing keyboard controls, provenance drawer, original imagery, reviewed downloads and isolated experiments. Preserve the original M1–M3 requirements alongside this expansion. The atlas becomes a continuous route through Explore. Existing bookmarks and the A shortcut continue to work.

| Current evidence | What remains |
|---|---|
| A Jupiter–Europa chapter, two mapped globes, ten reviewed images or mosaics | Complete the solar-system chapters, dynamic ephemerides, surface coverage and wider observation catalog |
| A common-epoch, 18-body JPL snapshot | Time-dependent states, minor bodies, spacecraft, rings and heliosphere |
| 22,951 Hipparcos records with selected parallaxes | Gaia, quality-aware distances, stellar motion, spectra, dust and other Galactic populations |
| Illustrative Galactic disk and 101 nearby catalog entries | Measured tracers, inferred structure, membership probabilities and deeper local-volume coverage |
| 43,107 2MRS entries and 160,579 quality-filtered 2dFGRS spectra | Deeper surveys, selection functions, independent density reconstructions and high-redshift fields |
| Selected supercluster anchors and spherical void approximations | Competing structure definitions, uncertainty, the early universe and background radiation |

Counts are retained records in the prepared cache. Cross-survey sums cannot be treated as unique-object counts. Recompute these figures per release from the source ledgers.

## 3. The experience

### One camera journey, several scientific views

- **Explore** preserves the selected object, orientation, scale and navigation history across transitions. Scroll or pinch to zoom, drag to orbit, shift-drag to pan. Search accepts common names, catalog IDs and sky coordinates. Offer explicit Up one scale, Back, Home, Follow, Frame, and a logarithmic distance ruler. Show a persistent scale and location breadcrumb.
- **Sky** shows what an observer sees in a chosen direction, time and band. Link a sky pixel to candidate objects along the sightline. A source with only an angular position remains selectable here. Keep it off the physical 3D map until it has a defensible distance.
- **Observations** opens the original exposure, spectrum, mosaic, data cube or time series. Pin several products to one object. Compare matched fields with coordinate-aware registration, resolution and band controls. Unregistered products open side by side. Always expose date, instrument, field of view, units, processing and credit.
- **Evidence** follows the selection. Show aliases, primary measurements, uncertainties, assumptions, citations, alternative estimates, last review and a link to the source product. A single toggle hides illustrative content. Another exposes survey coverage and sampling density.
- **Experiments** forks the scene into a separately labeled session. Preserve the original solar-mass lab, its physical tests and Reset. Add a cosmology comparison after distance calculations pass. Changing an assumption recomputes derived quantities only in the experiment.

Use the existing dark visual language. Keep controls quiet until needed. Provide keyboard equivalents, reduced-motion cuts, accessible names, numeric tables for every color scale, and redundant patterns for people who cannot distinguish the colors. A field must remain readable without glow effects.

### Five investigations required at launch

| Starting question | User action | Result that must be apparent |
|---|---|---|
| How large is Jupiter from Europa? | Compare its limb with the Moon, then move to the far side | Angular size follows geometry. The landscape is illustrative |
| Where does our map of the Milky Way become uncertain? | Turn off the disk illustration, then compare optical stars, infrared data and dust | The far side has different coverage. Missing detections cannot establish empty space |
| Which galaxies belong to our neighborhood? | Switch between distance, motion and published membership for the Milky Way, M31 and nearby dwarfs | Nearby on the sky and gravitationally associated are different claims |
| Is that gap a supervoid? | Rotate a survey slice, display its boundaries, compare to a matched random catalog, then open a published void fit | An observed deficit, a survey edge and a model outline have distinct meanings |
| What lies beyond the farthest visible galaxies? | Follow a deep field into a redshift shell and switch to microwave sky | Lookback time increases. The last-scattering surface is an epoch seen in every direction, with earlier epochs accessible through other evidence |

## 4. Scientific scope by scale

Each row in the [coverage register](coverage-register.json) is a release obligation. The following sections define what earns acceptance.

### S1 · Solar system and its outskirts

1. Give the Sun, eight planets, Moon, all five IAU-recognized dwarf planets at this baseline, major moons and ring systems individual records. Keep a versioned authority list for future changes. Include the Galilean moons, Titan, Enceladus, Triton and Charon in the first high-detail set. Include other cataloged satellites as searchable positions wherever solutions exist.
2. Ingest public small-body orbital solutions for near-Earth objects, the main belt, Trojans, Centaurs, trans-Neptunian populations, comets and interstellar visitors. Index the complete selected releases. Stream representative points with counts and disclose the sample. Retrieve full records on selection. Preserve orbit epoch, uncertainty, solution ID and validity. Never extrapolate encounter arcs beyond support.
3. Extend the chapter to rolling 30-day geometric coverage for major bodies, plus versioned historical intervals for eclipses, landings and flybys. Use barycentric ICRF states, km, km/s, TDB seconds past J2000 and pinned SPICE kernels. Support apparent viewing as a separate light-time and aberration-corrected mode. Preserve the current held-out limits of 5 km for Jupiter–Europa and 100 km for planet–Sun. Refine samples near encounters.
4. Separate albedo, elevation, radar, spectral products, clouds and time-varying phenomena. Show smooth or masked unknown regions. Permit landing only with validated solid-surface coordinates. Keep Venus radar distinct from cloud imagery, Jupiter cloud map dates visible and Saturn ring transmission wavelength-dependent. Show true-scale and schematic modes separately. Disable measurements when scale is distorted.
5. Add verified spacecraft tracks, instrument footprints, solar wind, aurora and magnetic-field measurements where available. Distinguish point measurements along a probe trajectory from modeled global fields. Show the Kuiper Belt, heliopause and proposed Oort Cloud with different evidence labels. The Oort Cloud is a statistical hypothesis. Do not assign invented positions to individual members.

**Acceptance.** A manifest accounts for every body in the selected releases, including those with only an orbit or name. Check both poles, longitude seams, night side, ring occlusion, surface collision, partial coverage, and three held-out epochs. Ship the backlit Saturn, Venus beneath the clouds and Neptune wavelength chapters with a genuine observation and an interactive comparison each.

### S2 · Stars and planetary systems

Use a pinned Gaia release for the core astrometric index. Keep Hipparcos as an independent comparison. Preserve reference epochs, coordinate covariances, photometry, quality flags, radial velocities when available, and source identifiers qualified by release. Link component stars, binaries, stellar remnants, variability and spectra. Distinguish observed companions from candidate associations.

For the local neighborhood, prefer vetted individual distances. For uncertain parallaxes use a documented posterior with its prior and interval. Retain negative parallaxes as measurements. Never place those stars at negative distances. Show a direction or a probability distribution when point placement is unsupported. Missing radial velocity is unknown. Motion playback must show its assumptions and stop at the declared validity horizon.

Connect confirmed exoplanets and candidates to their hosts, discovery method, mass or minimum mass, radius, period, orbital constraints and original references. Show unknown inclination, phase and node explicitly. Draw a family of allowed orbits or a period diagram when a unique spatial orbit is unavailable. Use a measured spectrum or light curve before offering an illustrative planet.

**Acceptance.** Retrieve every identifier in the pinned index by exact key. Test a binary, a high-proper-motion star, an uncertain parallax, a transiting system and a radial-velocity system with a minimum mass. The same object must survive sky-to-space switching without duplicate component counts.

### S3 · The Milky Way

Support heliocentric, Galactic and Galactocentric frames with named solar position and velocity assumptions. Compose the disk, bar, bulge, halo, stellar streams, clusters, star-forming regions, nebulae, supernova remnants, pulsars, compact objects and central black hole from individually sourced layers.

Combine optical astrometry with infrared imagery, radio H I and molecular-line surveys, three-dimensional extinction maps and X-ray data. Preserve velocity channels as velocities. Kinematic distance solutions must expose near/far ambiguity. Show line-of-sight emission in Sky when no position is justified. Publish the source and uncertainty of each arm fit and make alternative fits switchable. An external view of our Galaxy is a reconstruction.

**Acceptance.** An evidence-only view removes the procedural disk while retaining measured tracers. A cross-section through the Galactic center reveals dust, distance limitations and different band coverage. A selected nebula links back to the angular field and original band data.

### S4 · Local Group and Local Volume

Reconcile nearby galaxy catalogs with literature distances, NED cross-identifications and resolved imaging. Cover the Milky Way and Andromeda satellite systems, M33, the Magellanic Clouds, isolated dwarfs and candidate satellites. Expand to an initial 11 Mpc study volume. This radius is a project selection parameter. Include boundary-crossing distance intervals and objects with uncertain membership in separate filters.

Store each distance indicator independently, including Cepheids, tip of the red giant branch, eclipsing binaries and surface-brightness fluctuations. Keep calibration and correlated uncertainties. Show membership in published groups as a relationship with a source. Nearby peculiar velocities can dominate expansion, so a simple redshift inversion cannot replace these distances.

**Acceptance.** Inspect M31 in both a resolved mosaic and the group map. Compare two published distances without moving the galaxy silently. Test ambiguous dwarfs and aliases. Show a census by confidence and release rather than a permanent fixed total.

### S5 · Galaxy clusters, superclusters, walls, filaments and voids

Layer spectroscopy, photometric redshifts, distance indicators, peculiar-velocity reconstructions, X-ray cluster emission, microwave Sunyaev–Zeldovich measurements and gravitational lensing. Treat mass estimates as method-dependent. Keep projected lensing fields distinct from spatial mass models.

Provide raw redshift space, alternative flow-corrected reconstructions, density slices and published structure catalogs. Every density product must record the angular mask, radial selection, completeness weights, redshift quality, random catalog, smoothing scale and edge treatment. Use separately defined algorithms for density-connected structures and basins of flow. Identify their authors and definitions. Never turn a named supercluster into a uniquely bounded gravitational object by default.

Use Laniakea and the Shapley concentration as examples. Compare Boötes and Eridanus underdensities against their actual survey support. Offer profiles with errors and multiple fits. Show the microwave Cold Spot in an aligned sky view without claiming that alignment establishes causation.

**Acceptance.** Recover published centers and scales within the source’s stated tolerances. Run synthetic uniform and masked-catalog controls. An unsurveyed wedge must be flagged as unobserved. No automatic void label may survive solely because a region lacks data. Changing smoothing must disclose its effect on the recovered structures.

### S6 · Deep fields and the evolving universe

Use spectroscopy and imaging from Hubble, JWST, Euclid, DESI and SDSS. Preserve exact field boundaries, exposure depth, lens models, source-plane versus image-plane positions, spectroscopic confidence and full photometric redshift distributions where available. Link repeated images of a gravitationally lensed source instead of counting them as independent galaxies.

Offer a past-light-cone view with redshift, lookback time, emission age, comoving distance, luminosity distance and angular-diameter distance. A deep pencil beam stays a pencil beam. Outside its footprint show other observations or unknown coverage. A volume populated statistically from the observed distribution belongs in Experiments.

**Acceptance.** Follow one spectrum-confirmed distant galaxy from its native image through a spectral line to its distance model. Switch one candidate between alternate redshift solutions. Verify that its observed direction and measured flux remain fixed. Explain why observed ancient galaxies do not reveal their present-day appearance.

### S7 · Background radiation and the observational horizon

Render a full-sky microwave layer from released Planck and WMAP products. Offer frequency, component-separated temperature, polarization, foreground, confidence mask and residual views. Preserve HEALPix ordering, coordinate frame, beam, pixel window, units and native resolution. Match resolution and masks before taking a difference. Distinguish a temperature fluctuation map from absolute temperature.

End the electromagnetic journey at the last-scattering surface, roughly 380,000 years after the Big Bang. Explain why opacity limits the view. Show the particle horizon, last scattering and Hubble radius as distinct model quantities. An observer-centered sphere represents our past light cone. It gives no preferred cosmic center and establishes no physical wall. Do not fill an exterior with fictional objects.

Add a separate timeline for nucleosynthesis, recombination, the dark ages and reionization. Mark which constraints come from abundances, background anisotropies or later sources. Primordial gravitational waves and a directly imaged relic neutrino sky cannot appear as detections without qualifying evidence.

**Acceptance.** Round-trip a sky coordinate through the microwave map, verify sampled pixels against the released file, retain masked pixels as missing and reproduce an independent angular power comparison over a documented multipole range with appropriate corrections.

### S8 · Time-domain and multi-messenger evidence

Connect supernovae, variable stars, fast radio bursts, active nuclei, gamma-ray bursts, neutrino alerts and gravitational-wave detections to public event notices and revised localizations. Preserve event time standards, detection significance, alert version, retractions, sky probability maps and host-association probabilities. A credible region remains a region. An association remains a hypothesis until reviewed.

**Acceptance.** Replay one event from discovery through a localization revision. Integrate the supplied probability distribution to reproduce its stated credible area. A retraction remains in history and disappears from default confirmed-event counts.

## 5. The evidence contract

Use two independent labels for every visible layer. **Origin** is observation, catalog measurement, inference, simulation or illustration. **Coverage** is usable, low confidence, masked, outside footprint, below sensitivity, unavailable locally or unknown. Apply labels per field when a record mixes evidence. A measured redshift and its inferred distance must never share a single undifferentiated confidence score.

Every selection opens a chain from displayed value to transformation, source measurement, original data product and publisher. Preserve mutually inconsistent estimates. Show the default choice, reason, alternatives and the effect of choosing another. Provide plain-language explanations with a versioned bibliography. Treat scientific conclusions as revisable records. Store objections, superseding work and review dates alongside contested interpretations.

### Required persistent records

| Record | Required content |
|---|---|
| Release | Stable namespace, release/version, publication date, retrieval time, query, footprint, selection, rights decision, license text or link, credit, manifest hash and prior revision |
| Object | Internal ID, class, aliases, release-qualified source IDs, parent/component relationships, candidate status, discoverer and evidence links |
| Measurement | Value or distribution, physical unit, uncertainty or upper limit, covariance reference, instrument, method, frame, epoch, time scale, quality flags, source row and citation |
| Association | Two IDs, match method, probability or review status, alternatives, angular and temporal tolerances, provenance and revision history |
| Derived quantity | Input IDs and versions, algorithm and software hash, priors, constants, output units, uncertainty propagation, validity interval and independent check |
| Spatial product | Hierarchy key, bounds, reference system, native resolution, point count, sample fraction, coverage mask, no-data convention, beam or PSF, checksum and byte size |
| Scientific claim | Question, concise answer, scope, supporting and conflicting sources, review date, reviewer role, confidence language and supersession relation |
| Saved scene | Camera transform, frame, epoch, observer, selection, projection, active releases, cosmology, layer styles, evidence filters and missing assets |

Preserve original identifiers as strings. Keep the existing Maps and Frames catalogs independent. Add separate tables for spectra, light curves, events, footprints, derived volumes and literature. Enforce typed schemas at import. Unknown is null. A zero, nondetection, upper limit and missing value have different meanings.

**Example.** Selecting a 2dFGRS point shows its published sky coordinates, redshift and quality flag. Expanding distance reveals the chosen expansion history and integral. Changing cosmology updates the inferred radial coordinate and uncertainty. Exporting the scene includes the same source row, model configuration and filter criteria. A paper-based void overlay remains tied to the cosmology in its publication unless explicitly transformed.

## 6. Coordinates, distance and time

- Keep original frame and epoch metadata. Convert through tested transforms among ICRS, Galactic, supergalactic, heliocentric, barycentric and body-fixed frames. Record equinox where relevant. Keep positions in Float64 on the CPU, use camera-relative GPU coordinates and isolate depth ranges. Do not mix lengths in AU, parsecs, Mpc or h⁻¹ Mpc without a unit conversion.
- Provide an **observer clock** for the solar system, a **stellar reference epoch** for proper motion and a **lookback axis** for cosmology. Keep acquisition and publication dates separate from all three. A visual zoom changes scale, never physical time. Crossing a representation boundary keeps the focal direction and explicitly announces the change.
- Retain the existing H₀ = 70 km/s/Mpc, Ωₘ = 0.3 approximation only as a versioned low-redshift compatibility preset. Add a fully specified [Planck 2018 baseline](https://arxiv.org/abs/1807.06209) with radiation, neutrino assumptions, curvature, dark energy, recombination parameters and source-table reference. A matter-plus-dark-energy approximation alone is insufficient for the microwave epoch.
- For an FLRW model compute radial comoving distance from the integral of c/H(z) over redshift and lookback time from the integral of 1/[(1+z)H(z)]. Apply the curvature transform before deriving angular-diameter and luminosity distances. Display the selected definition everywhere a distance appears. The particle horizon requires integrating the expansion history to the early-time limit. Do not substitute c times the age of the universe.
- Validate background distances against a separately implemented reference such as [Astropy cosmology](https://docs.astropy.org/en/stable/cosmology/index.html) using identical assumptions. Validate last scattering and acoustic scales against a pinned Boltzmann-code result. Preserve posterior samples where a single symmetric error would be misleading.

## 7. Source acquisition and stewardship

[coverage-register.json](coverage-register.json) identifies official archives and selected scientific references. An archive entry is a discovery lead. Approval applies to an individual release and its exact usage rights. All proposed layers use already collected public evidence. Future missions or proprietary observations are optional later additions.

1. **Discover** only through reviewed hosts and documented interfaces. Prefer a bulk release, a stable catalog query or an official cutout service. Register manual imports where automation is unsupported. Honor rate limits, redirects, licensing, attribution and embargoes.
2. **Resolve** the DOI or release ID, file list, footprint, selection, calibration, data dictionary, update cadence and estimated transfer size. Show free disk space, persistent footprint and one-time processing cost before a large download.
3. **Validate** primary keys, units, coordinate ranges, release-specific null sentinels, quality bits, pagination, checksums and rights. Save input counts and explicit rejection reasons. Compare schema and row counts with the last good release. Quarantine unexpected changes.
4. **Transform** immutable originals into compressed partitions and tiles. Keep the recipe, software versions, random seeds, lineage and derived hashes. Count retained, rejected, duplicate and unmatched records. Keep independently observed repeats even when they describe the same object.
5. **Review and publish** a signed-off manifest through an atomic switch. Keep a local rollback revision. A failed check never advances a successful cursor or replaces a good dataset. A retraction invalidates dependent claims and marks saved scenes for review.
6. **Maintain** daily checks for active feeds while open, weekly checks for historical releases and release-triggered bulk refreshes. Publish a per-source health report including successful checks with no changes. Preserve offline-only mode. No background daemon or mandatory login.

### Coverage accounting

For each dataset show publisher total if supplied, queried rows, accepted rows, rejected rows by cause, source records resolved to entities, records with defensible distances, rows represented by aggregate tiles and records currently drawn. Record sky area, sensitivity, bands, time span and redshift limits separately. Show an unavailable denominator as unknown. Never turn the fraction of catalog rows ingested into a percentage of the universe discovered.

An overview cell carries the count of contributing records and its sampling rule. A displayed point may represent a group only when visibly identified as such. Zooming in replaces a parent tile with its children atomically. Overlapping catalogs preserve separate source counts and share a cross-match graph.

## 8. Local-first implementation

Keep React, TypeScript, Three.js/WebGL2, Node and the loopback server. Move bulk data work out of the render thread. Keep the existing VizieR JSON subsets as regression fixtures on prepared machines. A full Gaia release must never be parsed into a browser-sized JSON array.

| Component | Engineering work |
|---|---|
| `tools/ingest` | Release adapters, resumable downloads, integrity validation and review queue. Use Arrow/Parquet for bulk processing and SQLite indexes for exact IDs, aliases, citations and layer metadata |
| `tools/ephemeris` | Kernel preparation, adaptive state sampling, validity and independent held-out vectors |
| `tools/atlas` | Build HEALPix/HiPS sky tiles and multi-order coverage masks. Build a separate 3D octree for well-placed objects. Preserve radial probability distributions separately |
| `src/astro` | Unit-safe transforms, time conversion, uncertainty propagation, cosmological distances, observer geometry and independent reference fixtures |
| `src/render` and `src/workers` | Camera-relative point buffers, sky and map textures, progressive density layers, worker decoding, cancellation, context recovery and GPU memory accounting |
| `src/atlas`, `src/catalog`, `src/ui` | Unified selection, spatial picking, evidence inspector, accessible data table, time and coverage controls, reversible navigation |
| `src/tours` and `tests` | Declarative investigations, narrative source requirements, screenshots, numerical comparisons, stale-data and offline fixtures |

Provide three installation profiles. **Core offline** includes navigation across all scales, selected representative data, full-sky previews, masks, citations and the opening chapter. **Regional packs** add selected targets, sky footprints, spectra and higher resolution. **Research mirror** permits large external storage and complete pinned source releases. Publish measured sizes and prerequisites for each build. Users who choose the core profile must see what is aggregated and what requires an additional pack.

Retain the 5 GB configurable derivative cache with pinned content counted separately. Prioritize visible tiles and cancel obsolete requests. Target 60 fps at 1440 × 900 on the powered M4 Air, warmed p95 below 33 ms over 90 seconds, warm interactive view below three seconds and resident textures below 384 MiB. Record CPU, geometry-buffer and texture usage separately. Start with DPR capped at 1.5 and adapt toward 1.0 before discarding scientific detail. Measure a named hardware and browser configuration before claiming any budget. Provide a 2D sky, catalog and original-image fallback without WebGL2.

## 9. Delivery order and release gates

The increment numbers are stable identifiers. **Delivery order is U0 → U4 → U5 → U3 → U2 → U1 → U6.** Build the common evidence tools alongside cosmic structure and the observable horizon. Complete their acceptance checks before expanding local detail. Keep existing planetary and neighborhood features operational throughout. Carry source health and reproducibility through every release.

The first outward journey connects the galaxy surveys, superclusters and supervoids to distant quasars, deep fields and the microwave sky. At every transition, identify where observations end, which parts are inferred, and how a viewer can return to the same selection. A working microwave map alone does not close U5.

After the universe-scale gates, work inward through the Local Group, Milky Way and nearby stellar systems. Retain individual dwarf planets, Kuiper Belt populations and their orbital uncertainties, detached and scattered objects, the heliopause and the evidence for the Oort Cloud. Show survey limits on populations and distinguish individually tracked objects from population estimates.

| Increment | Deliverable | Required proof |
|---|---|---|
| U0 · Evidence foundation | Shared IDs, evidence labels, source drawer, masks, uncertainty and reproducible manifests | Trace one point and one image from selection to source and back. Interrupt an import. Restore the prior release offline |
| U1 · Dynamic solar system | S1, all original planetary chapters and solar-mass baseline | Geometric and image checks, trajectory validity, fixed-step conservation and timestep convergence, zero contamination of reference state |
| U2 · Stellar neighborhood | S2, linked exoplanets and first streaming Gaia pack | Exact-ID and cross-match tests, rejected-distance fixtures, motion and binary cases, bounded residency during repeated zooms |
| U3 · Galaxy and neighborhood | S3–S4, multiband sky, extinction and resolved galaxies | Switch off illustrations, inspect an obscured field, reconcile M31 aliases and show alternative distances |
| U4 · Cosmic structure | S5, masks, corrected densities and competing structures | Raw versus corrected comparison, masked uniform control, repeatable void profile and uncertainty |
| U5 · Observable horizon | S6–S7, deep fields, redshift timeline and microwave sky | Distance and pixel reference suite, lens duplicates, footprint boundaries and a reproducible full journey |
| U6 · Living reference | S8, release diffs, conflicts, retractions, research packs | Event replay, offline rollback, source health report, documented independent review and hardware benchmark |

### First build ticket

Replace one monolithic point layer with a spatially indexed 2MRS pilot. Keep the current route available until parity is proven. Partition all 43,107 prepared rows, retain their source keys, produce a low-resolution overview and expose a switch between the original and tiled views. Attach the publisher selection criteria and a real footprint where available. A point hull is insufficient evidence for a survey mask.

The ticket passes when the row multiset matches the current ledger, each parent count equals its children’s total, a deterministic sample of 100 selections resolves to the same IDs and redshifts, a hidden slice cannot be picked, canceled tiles cannot reappear, and the complete pilot replays with external networking disabled. Record the test device, timings, peak memory and upgrade path. Repeat on a Gaia region before committing to a full release.

### Acceptance suite for the definitive edition

- Compare 100 known sky positions across frame round trips. Require numerical error under one milliarcsecond away from singularities, plus separate pole and wraparound tests. This is a computation tolerance, independent of measurement quality.
- Compare distances and lookback times at z = 0.001, 0.1, 0.22, 1, 3, 6, 10 and 1100 against the pinned reference. Require relative numerical error below 0.1% with identical cosmological assumptions. Include zero-redshift and uncertainty-boundary cases.
- Test stale releases, malformed metadata, service outages, partial tiles, repeated identifiers, missing redshifts, source retractions and storage exhaustion. Verify that inaccessible products cannot be confused with observed emptiness.
- Record browser checkpoints at the opening photograph, Europa, the outer system, stellar neighborhood, Galactic center, Local Group, Shapley, a masked void, a deep field and the microwave sky. Test 16:10 and 16:9, keyboard-only, reduced motion, context loss and offline cold launch. Compare labels, orientation, selection and scientific values as well as pixels.
- Deliver a versioned source register, machine-readable coverage report, uncertainty guide, calibration and rights ledger, performance report, reproducible commands, known issues and public change log. Each required scale needs named scientific review. Leave every unverified gate open.

**The final test is explanatory.** A visitor who reaches the farthest view should be able to explain why some parts are richly mapped, why other parts remain uncertain, and which actual observations support what they just saw.


## After full acceptance

Once the complete Observatory scope and its verification gates have been met, create one original candidate tattoo design that conveys the scale of the universe. Use the finished atlas to choose its scale transitions. This is a separate creative deliverable after the full project, including local coverage.
