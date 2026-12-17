# Vascular v0.4 — layered FDTD reference-field imaging
Research simulation only, not medical imaging. Access: Vascular Lab > Geometry > Fullwave RF Lab.

## Method
2D TMz FDTD, 80 x 70 cells, dx=2 mm, dt=0.004 ns, 1100 steps, seven surface sources/receivers at x=-42...42 mm. Four artificial nondispersive layers (relative permittivity/conductivity S/m: 3/.005, 8/.06, 4/.025, 10/.09). They are NOT calibrated human tissues. Circular inclusion changes permittivity; no blood flow or anatomical organ model. Loss and sponge boundaries are simplified. Five Fourier frequencies 1–3 GHz; 21 distinct cross-antenna pairs; 105 complex observations. Source waveform and reference spectra are normalized, not calibrated S-parameters.

Nonlinear full-wave synthetic scan and background subtraction; linearized reference-field (Born-style) dictionary built from background-only fields from the same solver. No target position passed to reconstruction. 304 image cells at 4 mm spacing; positive normalized real matched filter; exploratory fixed score>0.25 and relative residual>0.0001 gates. 50% peak threshold for Dice. Same numerical forward solver for reference and target, not independent full-wave code validation. No grid-convergence or measured data. Shape reconstruction not accepted.

Nuisance correction projects the measured residual and each dictionary vector onto the orthogonal complement of two reference differences (layer boundary +2/-2 mm). The 2 mm test is in-model, not independent. 4 mm shift is held out from the nuisance basis, not a fully independent validation cohort.

## Executed standalone algorithm experiments
| Case | Raw position error mm | Corrected error mm | Corrected Dice |
|---|---:|---:|---:|
| A | 0 | 0 | .500 |
| B | 4 | 4 | .533 |
| C | 0 | 0 | .571 |
| D with noise | 1.41 | 1.41 | .500 |
| E +2 mm layer shift | 24 | 0 | .444 |
| F +4 mm held-out shift, noise | 20 | 4 | .500 |

Clean null and noise null: both methods no detection. +2 mm shift null: raw false detection, corrected no detection (basis includes exact shift). +4 mm shift null: both methods false detection; corrected score .302 and relative residual .00248. Corrected 6/6 positive cases within 4 mm and 3/4 negative controls; 4/6 raw within 4 mm and 2/4 raw negatives. Fixed exploratory cases, no sensitivity/specificity estimate. Corrected mean Dice ~.508; poor shape recovery despite good peak localization. No diameter estimates. Regression floor not acceptance. Tests on core JS functions executed separately, new repository CI and iOS device execution not verified. v0.3 Mobile CI succeeded.

## Next
Grid/time convergence and absorbing boundary checks, independently generated reference data, broader nuisance families including motion and calibration errors, hold-out multi-inclusion cases, iterative contrast reconstruction with uncertainty and abstention, measured phantom-only validation. No human exposure or clinical use.
