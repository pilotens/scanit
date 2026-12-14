# Vascular Geometry v0.2 — synthetic research

Access: dashboard > Vascular Lab > Vascular Geometry.

## Methods
2D tubular masks (straight, wide, bifurcation, deep, empty). Two radius states, +/-8%. Forward simulation integrates subcells on a 1.5 mm grid, with perturbed depth-dependent phase velocity, attenuation and lateral delay. Inverse model uses 3 mm point basis, constant 100 mm/ns velocity and exponential attenuation. 10 virtual antennas, 34 mono/bistatic pairs, 17 frequencies (1–5 GHz), 578 observations for each of two complex fields (mean reference-subtracted contrast and differential contrast). Independent seeded Gaussian noise on each field. Nonnegative accelerated proximal gradient with L1 penalty fits the fields separately. Shape is thresholded at 28% of peak after an arbitrary signal fit/amplitude gate. No Maxwell solver, electromagnetic boundary conditions, actual antenna hardware, calibrated physical units for signal intensity or clinical validation. Known static background assumed removed. This is model mismatch, not independent full-wave validation.

## Executed standalone algorithm results (six fixed synthetic cases)
|Case|Noise|Mismatch parameter|Dice|Estimated area mm²|Truth area mm²|Endpoint coverage|
|---|---:|---:|---:|---:|---:|---:|
|Straight|0.06|0.012|0.9583|630|666|2/2|
|Wide|0.06|0.012|0.9710|1053|1116|2/2|
|Branch|0.08|0.018|0.7854|792|1179|3/3|
|Deep|0.08|0.020|0.8661|549|594|2/2|
|Null|0.08|0.020|N/A|0|0|N/A|
|Branch stress|0.12|0.060|0.7580|792|1179|3/3|

Endpoint coverage means at least one segmented pixel within 3 mm of a known terminal point. It does NOT prove connectivity, correct branch count or topology. Dice is mask overlap, not diagnostic accuracy. Fixed cases are not a population or validation cohort; regression thresholds were selected after exploratory results.

Local inscribed-circle thickness at probe x=-3,z=36 mm: straight 4.24 mm (nominal diameter 10 mm), wide 9.49 mm (nominal diameter 16 mm). Both fail exploratory +/-2 mm criterion; the probe is not independently centerline-registered, and mask gaps may cause bias. Do not report this as validated diameter. Branches show substantial missing area even though endpoint coverage and signal fit are high. Displayed depth is the bounds of segmented pixel centers; no subpixel precision or penetration claim.

Run `npm run test:vascular-geometry` with Node >=22.7 (ESM syntax detection). The algorithm was exercised in a standalone JavaScript environment. The repository test script, full Expo build and native device performance are not verified in this development session.

## Next gates
- Estimate width perpendicular to a recovered centerline, topology/connectivity and branch count; compare under held-out noise and nuisance models.
- Independent full-wave simulation (e.g. FDTD) or measured phantom data; include heterogeneous dielectric properties, coupling, phase calibration and background residuals.
- No physical or human RF exposure testing without appropriate equipment, engineering review and validation.
