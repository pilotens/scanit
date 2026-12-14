# ScanIt RF Research — verification and calibrated phantom reconstruction

## Confirmed previous CI
Commit 5682fb57e4f1eac29f0c24fd4c5f385fbe182f79: Mobile CI run 49348837433 passed; RF Research CI run 49348837395 passed (tissue, multiangle, nonlinear, dispersive, volume, rf-dataset). These are regression and build checks, not physical or clinical acceptance.

## Calibrated phantom inverse
New schema scanit.rf.calibration-library.v1 contains a common declared probe type and 3–128 entries {x,y,z,dataset}, each dataset follows scanit.rf.phantom.v1. Every dataset must share source classification, calibration provenance, exact ordered antenna positions, frame, frequencies and port pairs with the scan. Separate reference and repeat sweeps required. Bounds: 12–2048 complex observations, at most 100000 point-observation products. Reference differences above 3 times the larger repeat norm or probe responses below 5 times their repeat norm are rejected. Zero repeat residual rejected. These are exploratory noise gates, not metrological confidence limits. Provenance is declared, not independently authenticated.

Uses signed real-stacked S-parameter differences. Positive L1-regularized linear inversion of empirically sampled calibration responses, deterministic every-fifth-observation holdout; train-normalized columns, 180 iterations. Gates: signal difference >=3 times repeat norm, train explained energy >=0.65, holdout explained energy >=0.5, maximum competing-column similarity <=0.98. Maps are relative coefficients of the declared probe response, not dielectric properties or anatomy. Known positive probe type, linear superposition and comparable reference environment are required. No assumption that normalized FDTD electric fields are S-parameters.

### Executed synthetic algebraic fixtures
| Case | Training explained energy | Held-out explained energy | Outcome |
|---|---:|---:|---|
| One on-grid target | 99.66% | 99.66% | correct maximum |
| Two on-grid targets | 99.62% | 99.48% | both dominant coefficients correct |
| Null | — | — | abstain |
| Target outside sampled region | 46.36% | -64.42% | abstain |
| Mismatched frame | — | — | reject input |

75 complex observations; 27 calibration positions. Simulated scan uses small phase/amplitude perturbations and independently generated synthetic noise, not independent full-wave or instrument data. All positive targets are sampled calibration locations. Negative explained energy means worse than predicting zero difference. No physical resolution or sensitivity estimate.

### Usage
RF Research > Calibrated Phantom Lab. Paste JSON object with scan and library properties or select an explicitly synthetic fixture. Desktop:
`node scripts/reconstruct-phantom.mjs scan.json library.json result.json`
Output refuses overwrite. Input can be formed from strict .s2p converter documented in v08-v09. No direct instrument control. Do not collect human data.

## Release gate
**Research software is not equivalent to a finished body scanner.**
- Implemented: synthetic 2D and 3D research forward/inverse prototypes; dispersion; file validation and calibrated-library inverse; UI; automated tests.
- Still incomplete: common dispersive 3D nonlinear inverse, independent numerical benchmark, broader blinded tests and stable geometry recovery; no evidence these satisfy an organ-imaging requirement.
- Blocking: real calibrated RF instrument data, measured calibration dictionary, independent blind non-human phantom experiments, antenna characterization, physical exposure and regulatory review, appropriate clinical evidence and authorization. No clinical or human use.
- Latest branch is a draft PR; prior CI success is not a release approval. Do not infer completion from regression success.
