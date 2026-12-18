# The Observatory · Universe-scale review

**Review status — open.** This packet covers the current large-scale structure, deep-field and microwave views. It records checks a reviewer can reproduce and questions that require independent scientific judgment. No sign-off has been recorded.

## Follow the observations

Run `npm start` after the data setup and production build. Open the local app, choose **Cosmic atlas**, then **Universe in 3D**. Start with the horizon and drag the globe to see which apparent gaps rotate with the survey. The observer stays at the origin.

1. Select **Farthest JADES observation**. The reported redshift is 13.2 in this selection. Use **Follow this light** and confirm that the timeline retains the target and redshift. Compare emission age, light travel time and comoving distance. The target is a record in a limited field. No claim of a universe-wide record is intended.
2. Return through **3D surveys**. Select all DES slices and wait for 30/30. Expect 2,840,782 observations across all six layers. Zoom to **Galaxies** and reduce slice thickness. Check whether the limited DES footprint and 2dFGRS strips remain distinguishable. Duplicate observations, survey overlaps, peculiar motions and photometric uncertainties limit interpretation.
3. Choose **Compare this direction**. For the selected JADES grade C record, check ℓ = 223.53°, b = −54.40°, WMAP −0.37 µK and Planck +2.91 µK. Move the crosshair and use **Return to sightline**. Switch between Planck and WMAP at the horizon. The displayed far hemisphere has a common 5° beam. The temperature beside a selected observation samples its actual direction, even for a foreground point that projects onto a different part of the far hemisphere. Masked values should remain missing.

## Check a claimed underdensity

Open **DES light cone**. At the default Cold Spot cell, six galaxies occupy 0.87 deg² with 263 random positions before pooling. The default pooled weighted ratio is 1.041 in that sky cell and 0.736 for its seven-row wedge cell. Each ratio describes a different angular support. They cannot be treated as two independent detections.

- Set pooling to **Single cell**. Compare the result with a wider region and inspect the unpooled survey coverage. A cell below 30% native coverage or 20 randoms stays withheld regardless of neighboring counts.
- Select **Random split A / B** to inspect the noise visible when both samples trace the survey selection. Check the response to the additional ten-object minimum in group B. This split cannot model cosmic variance or errors shared by the underlying random catalog.
- Choose **Locate DES 327358411** in the default cell. Check its photometric interval and object identifier in the atlas. The density product covers the high-density selection through z = 0.65. The 3D layer also includes the higher-luminosity selection through 0.90.
- Compare with **Eridanus supervoid → DES sightline** and **Boötes Void → Check SDSS coverage**. Different tracers, masks and radial ranges limit cross-survey comparisons. A projected deficit cannot establish an explanation for the microwave Cold Spot.

## Review the image and lens evidence

Open **Gravitational lens**. Inspect Abell 2744 with Hubble and Webb at a fixed observed position. Switch between CATS and UNCOVER. Check that multiple images retain one source association, that the mass model is identified, and that outside-footprint positions show missing support. The 149 image positions are associated with 50 sources. Magnification and inferred source position depend on the lens model.

## Reproduce the numerical checks

From the prepared repository run the following commands. The reference generator writes a local fixture. Review any changes before accepting them.

```sh
npm run build
npm test
npm run data:verify
PLAYWRIGHT_BROWSERS_PATH=.browsers node tools/atlas/survey-journey.mjs
.venv-field/bin/python -B tools/atlas/check_des_cone.py
.venv-field/bin/python -B tools/atlas/volume_references.py
git diff -- reports/volume-references.json
npm run test:e2e -- --grep '3D surveys|DES light cone|UNCOVER|observable universe'
```

The Astropy audit independently bins all 1,774,405 galaxies and checks occupancy for 70,865 sampled random positions. The fixture covers four camera orientations and four sightlines, including a near-polar camera. Tests compare depth, sky offsets, comoving distance and both direct and far-hemisphere HEALPix indices. The horizon uses a flat radiation-inclusive background with H₀ = 67.4 and Ωₘ = 0.315. The DES wedge follows the atlas convention of H₀ = 70 and Ωₘ = 0.3. Compare at fixed redshift when moving between them.

## Review record

| Scale | Judgment requested | Reviewer and decision |
|---|---|---|
| S5 | Survey selection, pooling, void profiles, mask and edge thresholds | Pending |
| S6 | Spectral quality, association of repeated images and field limits | Pending |
| S7 | Beam matching, polarization convention, distance model and mask interpretation | Pending |

For each decision record the release or Git revision, reviewer name and affiliation, date, measurements repeated, exceptions, required corrections and disposition. Numerical agreement alone does not close these reviews. The full project still requires local-scale coverage, source stewardship, event history, hardware validation and the other gates in the specification.
