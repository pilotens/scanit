# ScanIt Vascular Lab — research prototype v0.1

Open the Vascular Lab from the dashboard. No radio hardware is accessed. No patient data is collected. Do not use for medical evaluation.

## Model
A 2D homogeneous effective medium with propagation speed 100 mm/ns and arbitrary exponential attenuation 0.012/mm. A synthetic point scatterer represents a differential pulsation-related contrast, not a physical artery or a simulated time series. Complex observations are generated over 10 antenna positions, 19 mono/bistatic pairs and 17 frequencies (1–5 GHz). Independent seeded Gaussian noise is added to real and imaginary values. A normalized complex matched filter evaluates an 825-cell grid. The 0.25 coherence gate is arbitrary and has no clinical or statistical calibration. 3 mm grid spacing is not spatial resolution.

## Test protocol
Run `node --experimental-strip-types scripts/check-vascular.mjs` (Node 22+). Four known point positions plus two null controls. Target tolerance 5 mm is a software regression criterion, not a claim about hardware resolution. Additional tests cover invalid observations and deterministic noise.

The forward and inverse models are identical (inverse crime). These tests cannot establish physical feasibility, real-world sensitivity, specificity or resolution. The map shows model coherence, not dielectric permittivity or anatomy.

## Next experimental gates
1. Independent electromagnetic forward solver or measured phantom data; include model mismatch, coupling, reflections and heterogeneous material.
2. Versioned ingest contract for calibrated complex S-parameter sweeps, antenna geometry, reference/background acquisition and timestamps. Do not label imported data as synthetic or infer anatomical structures.
3. Independently measured phantom-only validation, blinded positions, null controls, multiple targets, systematic position error and repeatability.
4. Physical RF equipment evaluation with appropriate exposure and regulatory review before any human use.
