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


## Integrated dispersive 2D inverse
New dispersiveSweep exposes the same multistatic TissueSweep contract as narrowSweep, with a 1 GHz Ricker pulse, fitted passive Debye material memories, 2 mm mesh, 0.004 ns step, and 6 ns default duration (the shared cycles parameter means duration in ns for the pulse solver). Frequencies sampled at .6/1/1.4 GHz. Unknown signed 4 mm patches modify epsInf and static sigma, leaving background relaxation poles unchanged. The nonlinear inverse is reused with this solver callback, not a frequency-frozen approximation for forward updates. The Jacobian remains an approximate block-center response. Clamps prevent negative conductivity or epsilon_inf below 1. No general dispersion inversion. Synthetic scan and reference share the solver. No independent physical data.

Executed standalone:
| Configuration | Raw peak error | Dice | Final held-out squared error / initial | Outcome |
|---|---:|---:|---:|---|
| Shallow, front, 1/1.4 GHz, 2 updates | 4 mm | 0.600 | 0.1691 | experimental fit |
| Deep, front, 1/1.4 GHz, 2 updates | 53.67 mm | 0 | 1.1197 | abstain |
| Same deep pulse scan, narrowband inverse | 53.67 mm | 0 | 1.0483 | abstain |
| Deep, front+sides, .6/1/1.4 GHz, 3 updates | 4 mm | 0.3846 | 0.2180 | experimental fit |

Front vs front+sides changes sensor configuration, frequency count and iterations, so improvements cannot be attributed to geometry alone. Deep-shape acceptance remains unmet. The comparison between narrowband and dispersive implementations is a model-mismatch experiment, not an independent full-wave benchmark. UI selector and `npm run test:vascular-dispersive-inverse` added. 3D dispersive integration remains incomplete.


## Direct harmonic verification and geometry acceptance
frequencySweep solves the discrete complex steady-state equations directly by banded LU, no time stepping. It implements both frozen material coefficients and the harmonic response of the trapezoidal Debye auxiliary states, including the same sponge damping and additive point-source convention as the time-domain solver. It shares the discretization, material library and geometry with FDTD: this is a separately implemented numerical verification, not an external physical benchmark. No-pivot LU is checked against the original matrix residual; ill-conditioned pivots or excessive residual cause failure.

Executed planar/bounded reference comparisons, front geometry, 1/1.4 GHz: frozen time vs harmonic relative complex cross-channel L2 difference 0.8789%; dispersive pulse vs harmonic 0.06161%. Maximum direct linear-system residuals approximately 6.2e-15 and 6.4e-15. These establish internal consistency in this configuration, not mesh or physical accuracy.

Two separate harmonic-generated target scans reconstructed with the time-domain dispersive inverse:
| Target | Peak location error | Dice | Held-out squared error / initial | Geometry acceptance |
|---|---:|---:|---:|---|
| (-12,28), 6x6 mm semiaxes | 4.00 mm | 0.6207 | 0.1774 | FAIL |
| (-7,35), 5x7 mm semiaxes | 5.10 mm | 0.5263 | 0.3756 | FAIL |

Target geometry/material name is not supplied to the inverse; both solvers share the same discrete physics. The second target center lies between reconstruction grid points. Exploratory research acceptance criteria selected here: peak error <=4 mm and Dice >=0.80, plus accepted model fit. These are engineering targets, not clinical requirements. Both fail. `npm run test:vascular-harmonic` tests numerical consistency and reports geometry; `npm run test:vascular-geometry-acceptance` returns nonzero on geometry failure. Ordinary green CI cannot override failed geometry acceptance.

### Remaining release decisions
The 2D dispersive forward and nonlinear inverse are now integrated; 3D dispersive nonlinear integration remains incomplete. The calibrated-library method is a separate measured-data-compatible path; no measured library has been supplied or verified. The direct harmonic check verifies discrete equations, not an independent external solver, physical phantom or anatomy. Do not mark the project finished or release for body scanning.


## Dispersive nonlinear 3D research prototype and enhanced 2D geometry

Prior commit f0212b5773e8a47b02cef74e543d8b9cb58e22e4: RF Research CI 49354153227 passed. Mobile CI 49354153260 failed on TS18048 (possibly undefined peak in calibrated viewer). Optional access and fallback added in 8ccc0ceb6a04d369020a7b90f69590884fb738bb. Latest CI must be checked separately.

### 3D dispersive inverse
New pulse-volume solver has 22 cubed cells (10648), 4 mm forward spacing, .006 ns time step, 6 point sensors and 45 cross-channel observations at 1/1.5/2 GHz. Vector E/H and three polarization memory fields, artificial homogeneous single Debye material (epsilon infinity 4, delta 2, tau .05 ns, static sigma .03 S/m); not a tissue model. 125 reconstruction patches on 8 mm spacing. Approximate vector Born Jacobian, nonnegative epsilon-infinity contrast, iterative full forward updates and held-out channel gate. Conductivity and relaxation parameters not estimated. Same solver generates target and reference. No noise injected in current tests, no external 3D numerical or physical validation. Source/sponge conventions inherited from earlier vector prototype.

| Case | Peak error | Dice | Final held-out squared error / initial | Outcome |
|---|---:|---:|---:|---|
| On-grid sphere | 0 mm | .6316 | .01665 | fit accepted; geometry fails |
| Off-grid sphere | 5.20 mm | .3077 | .00607 | fit accepted; geometry fails |
| Weak noise-free sphere | 0 mm | not recorded in standalone check | .22754 | fit accepted; geometry not established |
| Null | — | — | — | abstains |

These are separate standalone executed numerical tests. Combined run timed out in the tool; tests were repeated in subsets. New CI job and app view Dispersive 3D Lab added. `npm run test:vascular-pulse-volume` checks regression; `npm run test:vascular-volume-acceptance` fails if geometric targets fail. Good signal fit does not establish shape or accuracy.

### Enhanced 2D geometry
Same two harmonic-generated test objects as before, now 7 front/side sensors and .6/1/1.4 GHz, 3 iterations, instead of 5 front sensors, 1/1.4 GHz, 2 iterations. This is a joint configuration change, not isolated effect of one parameter.

| Case | Original error / Dice | Enhanced error / Dice | Enhanced acceptance |
|---|---|---|---|
| (-12,28), 6x6 mm | 4 mm / .6207 | 0 mm / .8571 | PASS |
| (-7,35), 5x7 mm | 5.10 mm / .5263 | 1.41 mm / .7059 | FAIL |

Held-out squared residual fractions .09812 and .12205. An exploratory spatial quadratic smoothing variant on the second object lowered Dice to .5217 and was not committed. These are known development targets, not independent holdout geometry validation. Thresholds unchanged (peak error <=4 mm and Dice >=.8). Enhanced cases included in harmonic regression and acceptance command. Original cases retained; full acceptance remains failed.

3D dispersion + nonlinear optimization now exist in an artificial homogeneous phantom; anatomical heterogeneous 3D integration, estimation of general dielectric dispersion, stable geometry and physical validation remain incomplete. Keep research draft; no body scanner deployment.


## Heterogeneous 3D multi-Debye and two-parameter volume inversion
Verified previous commit 801999f372e41277b1fe05b95bc9af8ecd84bb14: Mobile CI 49364144103 and RF Research CI 49364145437 both passed.

New tissueVolume: 22³ vector FDTD cells, dx=4 mm, dt=.006 ns, cubic synthetic phantom of half-width 24 mm with coarse skin/fat shell, muscle and two ellipsoidal lung regions, air outside. Nominal existing passive multi-Debye models. Six z-polarized additive virtual sources in air, 45 complex observations sampled at .6/.8/1 GHz from .8 GHz pulse. No anatomical scale validation, no real antennas; coarse discretization cannot resolve actual skin thickness or guarantee accurate material boundary physics. Sphere target replaces material with one of blood/heart/bone/fat. Same forward solver and known background for reference and target. No new external tissue data.

Inverse estimates signed shifts in epsilon-infinity and static sigma, not relaxation poles or actual tissue identity. Approximate center-field vector Jacobian, regularized bounded updates, full forward re-simulation. 125 or 729 unknown spatial patches; 250 or 1458 scalar parameters with only 90 real observations before holdout. Severe underdetermination. 8 or 4 mm patch spacing, unchanged 4 mm forward mesh. Synthetic Gaussian noise of specified relative RMS; gate uses known injected noise, not calibrated instrument uncertainty. Coefficient clamps and model mismatch can bias estimates. Gate: relative residual >max(.001,3*noise), training residual fraction <=.6, held-out fraction <.95. Not geometric acceptance.

Executed standalone, 800 steps and 1 update after longer combined run timed out:
| Case | Peak error | Dice on native inverse grid | Remaining training squared error | Remaining held-out squared error | Fit gate |
|---|---:|---:|---:|---:|---|
| Blood-like sphere (0,0,0), r8, spacing8 | 0 mm | .7692 | .60557 | .35904 | insufficient-fit |
| Same target and signals, spacing4 | 0 mm | .6966 | .07592 | .15503 | experimental-fit |
| Off-grid (-3,5,-5), r7, spacing4, noise .001 seed27 | 5.916 mm | .6552 | .06399 | .07025 | experimental-fit, wrong position |
| No target, noise .001 seed27 | — | — | — | — | weak-residual (.001007) |

Native-grid Dice is NOT a fair cross-grid comparison. Added commonLatticeDice: evaluate both piecewise-constant inverse patch fields on the same 4 mm lattice, x/y/z -20..20 mm; use the same half-peak magnitude threshold, truth sampled on that lattice, zero outside modeled patches. Executed repeat coarse case: common Dice .493827. Fine case common Dice equals native .696629 by construction for target entirely within modeled fine grid (all added margin points are outside truth and zero prediction). Off-grid fine case likewise .655172. Thus finer spacing improves common-grid Dice for this one target, but neither reaches .8. No claim of physical resolution. Under unchanged criteria (max peak error 4 mm, Dice>=.8 and fit gate) all positive cases fail. Not independent validation.

App: RF Research > Volume & Wave Lab > Dispersive 3D Lab > Heterogeneous 3D Lab. Select inverse spacing and noise, inspect delta-epsilon, delta-sigma and combined contrast slices; both native and common lattice metrics. Heavy synchronous computation, no iPhone performance test. `npm run test:vascular-tissue-volume` regression; `npm run test:vascular-tissue-volume-acceptance` exits nonzero on geometry failure. New research CI job configured; whole new suite not yet verified.

Remaining gates: more independent observations and polarizations, physically verified Jacobian at heterogeneous interfaces, mesh/time convergence and independent 3D solver benchmarks, improved inversion with controlled priors and robust noise/reference mismatch, independent blinded phantom tests, measured RF calibration and hardware integration. No physical or medical release.


## Multi-polarization and information analysis
Verified previous commit 4a2a85624f09cb026c0923aa5e1225568f424f5d: Mobile CI 49372508935 and RF Research CI 49372508919 both passed.

Optional polarized array adds x-polarized virtual port at site 2 and y-polarized virtual port at site 5; same six physical positions, 8 excitation runs instead of 6, independently sample matching receive components. Exclude colocated port pairs. 78 complex observations vs 45; no additional physical antenna positions. Shared 4 mm forward/inverse lattice, 729 patches, 1458 real unknowns. Same simulated reference and scan used for nested array comparison, 800 steps. New linearized signed dual-parameter solver uses L2 ridge and optional group sparsity on scaled paired coefficients. Held-out partition groups ALL frequencies and polarizations of the same physical site pair; no fold leakage across those combinations. Still same numerical model, not independent validation. Standard and polarized training dimensions 72/132 real and holdout dimensions 18/24 real. Effective Jacobian dimensionality = trace(JJ^T)^2 / trace((JJ^T)^2) using training channels and parameter scales 10 and 0.4 S/m, not numerical rank or independent physical measurements.

| Array | Complex observations | Effective dimensionality | Reference reciprocity relative error |
|---|---:|---:|---:|
| Standard | 45 | 10.7768 | .002753 |
| Polarized | 78 | 15.5957 | .002638 |

### Executed noiseless paired tests (L2 default)
| Target | Array | Peak error mm | Common Dice | Training explained energy | Held-out explained energy |
|---|---|---:|---:|---:|---:|
| Central blood-like | standard | 0 | .7470 | .9456 | .8088 |
| Central blood-like | polarized | 0 | .7294 | .9652 | .9432 |
| Off-grid blood-like | standard | 5.916 | .6441 | .9516 | .9146 |
| Off-grid blood-like | polarized | 5.916 | .6154 | .9645 | .8970 |

All four pass signal gates but fail geometry (Dice >= .8 and maximum error <=4 mm). Known synthetic noise-only .001 seed27 abstains for both arrays. Extra polarization improves modeled information metric and central held-out fit, not geometric recovery in these two cases. Different number of channels and source polarizations; no physical resolution claim.

Off-grid target exploratory group sparsity (polarized): coefficient .025 gives Dice .7037, held-out explained energy .9175; coefficient .075 gives Dice .7273, held-out .9008. Both peak error 5.916 mm. Default retained L2, no selection on truth for production. Group sparsity is a separate user-selectable option. A small numerical perturbation at (0,0,0), de=.1, ds=.001 S/m compared with approximate complex Jacobian across 78 observations: relative prediction error .15283, signed coherence .98880, norm ratio 1.02174. Only one location, step size and combined perturbation; approximate Jacobian requires further validation. No exact Jacobian or independent 3D Maxwell verification.

App: Heterogeneous 3D Lab > Polarization & Information Lab. New regression and separate acceptance command (`npm run test:vascular-polarized`, `npm run test:vascular-polarized-acceptance`). New CI job configured. Standalone core results executed; entire latest suite and native performance not yet verified. No actual RF data, no patient imaging. Geometry and physical acceptance remain failed/unverified.


## Shape priors, total variation and central-difference verification
Verified previous commit 57c12efcf6dc58d4c033edf0cdb0210895d9f187: RF Research CI 49377205474 and Mobile CI 49377206885 both passed.

Central finite differences at (0,0,0), de=0.1 and ds=0.001 S/m with 800 time steps and polarized 78-observation setup: compare half difference of plus/minus FDTD runs to approximate scaled Jacobian. Relative error 0.152676, coherence 0.988813, predicted/observed norm 1.021384, even residual (average of +/- relative to baseline, normalized by odd response) .000511. Small nonlinear remainder in this probe; central differencing does not resolve the approximate Jacobian error. This verifies one combined direction only; no adjoint-state solver or full exact Jacobian implemented.

Vector edge total variation: Chambolle-Pock style primal-dual iteration, scaled L2 fidelity and ridge, joint TV of the two scaled coefficients on nearest-neighbor edges, bounded coefficients; 400 iterations, TV weight relative to initial gradient. Fixed 4 mm lattice, 78 complex observations; same physical site-pair holdout. Exploratory off-grid target (-3,5,-5), radius 7:
| TV setting | Peak error mm | Common Dice | Held-out explained energy |
|---|---:|---:|---:|
| .01 | 5.916 | .6154 | .9432 |
| .025 | 8.660 | .5882 | .9332 |
| .075 | 7.681 | .5000 | .8528 |
No general improvement. L2 remains baseline.

Separate compact-volume search explicitly assumes exactly one sphere of uniform signed material contrast. Candidate centers are 4 mm grid points, radii [4,6,8,10,12] mm, fit two bounded material coefficients with regularized quadratic optimization on training channels only. Holdout and competing candidate objective checks are exploratory; not a confidence guarantee. No supplied target center or radius, but strong sphere prior. Not free-form imaging.
| Test | Center error mm | Common Dice | Held-out explained energy |
|---|---:|---:|---:|
| Central blood-like sphere | 0 | 1 | .98116 |
| Off-grid blood-like sphere | 1.732 | .82051 | .94270 |
| Elongated patch contrast (12,4,4 mm semiaxes) | 0 | .19565 | .97344 |
| Clean reference | — | — | abstains |
Both known development sphere targets pass unchanged engineering targets; elongated shape fails despite accepted fit. The elongated contrast uses additive material patches rather than a full tissue replacement. This is a deliberately mismatched model-class test. No physical independence, no generalization evidence, no real data, no anatomy. Do not select sphere prior as general scanner default.

TV and separate sphere comparison added to Polarization & Information Lab. Regression command `npm run test:vascular-shape-prior`; strict out-of-model geometry test `npm run test:vascular-shape-acceptance` exits nonzero when geometry fails. Core standalone experiments executed; combined new CI and native testing not yet verified. Next technical gates: exact discrete tangent/adjoint verification across locations, model-class uncertainty, independent blind shapes, physical phantom validation. Human or clinical use remains out of scope.


## Discrete tangent propagation and connected/multi-component geometry
Verified preceding commit dbc8384a05e8c5aebc731ed431dd4001690f7f31: RF Research CI 49382444316 and Mobile CI 49382444458 completed successfully.

New tangentVolume propagates directional derivatives of all E, H and Debye auxiliary states through the exact implemented discrete update, at the baseline material model away from nondifferentiable epsilon-infinity and conductivity clamps. The tangent of E_next includes den*((d_epsilon-d_g)*E_old-(d_epsilon+d_g)*E_next), with d_g = d_sigma*112.9409067*dt/2; source, damping and pole coefficients held fixed. Normalized complex derivative outputs use the same pulse Fourier convention. This is a forward-mode Jacobian-vector product (Jv), not a full Jacobian, reverse-mode adjoint, or independently validated Maxwell solver. It duplicates the forward update; regression checks against tissueVolume are necessary to prevent divergence. Source subsets are explicitly labeled and rejected by existing full-array inversions; defaults unchanged.

Executed 800-step central-difference comparisons, each 42 directed complex observations (two selected transmitters, seven other receivers, three frequencies, includes colocated cross-polarization if applicable):
| Direction | Sources | Relative tangent error vs central difference | Even residual / odd response |
|---|---|---:|---:|
| Center de=.1, ds=.001 S/m | 0,6 | 4.6140e-7 | 4.4306e-4 |
| (8,0,0) de=.02 and (0,4,0) ds=.0004 S/m | 1,7 | 9.7192e-7 | 2.4892e-4 |

The earlier approximate kernel had ~15% relative error for a different channel set and combined central direction; not a controlled identical-channel comparison. New result verifies local discrete differentiation only. It is not yet used to form an exact full-volume inverse and no physical uncertainty estimate follows.

Connected mask search: 4 mm lattice, beam width 6, up to 48 voxels, two shared signed contrast coefficients, approximate Born columns, training-only two-parameter bounded fits and fixed voxel-count penalty .0015. Optional maxComponents=2 allows residual-ranked new seeds (up to 12) with additional component penalty .01; a single component remains allowed. No supplied true mask. These are restricted piecewise-constant shape models, not arbitrary material fields. Same simulated known reference and target, 78 complex observations, grouped physical site-pair holdout. Synthetic targets are additive material patches (de=5, ds=.3), noiseless, no independent phantom. Shape metrics: binary Dice on common 4 mm lattice, centroid error (NOT prior peak error), and six-neighbor connected component count. Endpoint/junction voxel counts are lattice descriptors, not vessel topology.

| Synthetic case | Max components | Dice | Centroid error mm | Held-out explained energy | Recovered / actual voxel count |
|---|---:|---:|---:|---:|---:|
| Elongated | 1 | .625 | 0 | .99003 | 5 / 11 |
| Branched | 1 | .92308 | .6880 | .98941 | 13 / 13 |
| Two separated | 1 | .51429 | .46657 | .95356 | 21 / 14 |
| Two separated | 2 | .600 | 0 | .98287 | 6 / 14 |
| Branched | 2 | .89655 | .59367 | .98974 | 16 / 13 |

Two-component option recovers 2/2 components on separated case and 1/1 on branched case; branched endpoint voxels 3/3, junction voxels 3/1 (wrong). Single-component model necessarily creates a false connection or omits a region on separated case. Clean reference abstains. All positive signal fits pass their exploratory gate; elongated and separated masks fail Dice >=.8. For branched cases the limited mask criterion (centroid error <=4 mm, Dice>=.8, correct component count) passes; complete topology not established. Known development cases only. The previous sphere-only elongated case had Dice .19565; connected prior improves it but still fails.

Connected Shape Lab: explicit synthetic truth comparison, one/two component option, axial slice masks and lattice topology metrics. No device performance verification. Regression `npm run test:vascular-connected`; geometry acceptance `npm run test:vascular-connected-acceptance` fails if mask criteria fail. Whole new CI pending; individual numerical cases executed. One initial all-source perturbation comparison timed out, so source-subset verification was implemented. Full exact Jacobian/adjoint, integration of Jv into inversion, independent external 3D numerical benchmark, broader blinded shapes/noise, measured calibration/phantom data and physical validation remain release blockers. No medical or human use.


## Exact local material refinement, model ambiguity and blind phantom workflow
Verified preceding commit f552df2bcb8697621cc15528e4da544f7b04bf07: RF Research CI 49391502556 and Mobile CI 49391502675 completed successfully.

tangentVolume now accepts a nonzero baseline contrast for local Jv evaluation away from physical coefficient clamps. refineMaterial uses the two exact discrete tangent directions (uniform epsilon-infinity change and uniform static conductivity change over a supplied fixed mask), damped two-dimensional Gauss–Newton, positive bounded coefficients and explicit full-forward training acceptance. Source split excludes same-site and reciprocal validation pairs from training. Validation can report degradation; it does not select steps. If a mask is estimated from the same validation data, this split is conditional and not independent end-to-end validation. Not full-volume exact inverse, adjoint, or shape recovery.

Executed fixed-mask test: 3 voxels at x=-4,0,4; y=z=0, de=5, ds=.3 S/m, initial de=2, ds=.1, 800 steps, sources [0,1], one update. Correct mask: de=4.9580056, ds=.2959480, training explained energy .6014527 to .9998748, validation .6022462 to .9998754. Wrong orthogonal 3-voxel mask: de=4.6723773, ds=.2708858, train .9899137, validation .9906874 despite Dice 1/3. Identical reference/scan abstains. No noise or independent physical data.

compareHypotheses: rank candidates using training residual only; reject best if training or validation relative residual norm exceeds declared tolerance; abstain if a geometrically distinct competing candidate also fits within tolerance. Does not search all possible geometries, estimate noise or supply a statistical confidence interval. Executed with the above two reports: residual norms .01119/.01116 and .10043/.09650 (train/validation). Tolerance .12 yields ambiguity (no candidate); .03 yields conditional correct candidate within this restricted hypothesis set. Tolerances are illustrative and uncalibrated. New Material & Ambiguity Lab executes synthetic experiment on web only until native performance verified. CLI regression test: npm run test:vascular-material-refinement.

Blind phantom protocol: separate prediction and scoring stages for the measured-phantom-compatible calibration library. Predeclare point threshold, distance tolerance and point F1 criterion; record SHA-256 of prediction file with independent custodian before truth release. No overwrite. Hash verifies byte integrity relative to recorded digest, not actual blindness, authenticity, timestamps or calibration. Score one-to-one point matching, not volume Dice. Invalid datasets cannot pass negative controls. Executed core synthetic fixtures: 4/4 (one and two sampled targets, null, out-of-domain). Existing calibration fixture is deterministic and algebraic; this is protocol smoke testing, not independent blinded evidence. CLI regression configured; complete new CI pending.
See docs/vascular-blind-phantom.md for file contract and use.

Release gates recorded in docs/vascular-release-gates.json. npm run rf:release-check reports blockers and exits nonzero; npm run rf:geometry-acceptance runs all six strict geometry commands and preserves each result (always blocks physical/clinical release). Status entries are documented evidence, not fresh test results. No automated authority to authorize body scanning. Full exact inversion, geometry, external numerical benchmarks, real hardware acquisition/calibration, blind physical phantom validation, native performance and human exposure/regulatory/clinical review remain blockers. No human or medical use.


## Exact regional inversion and training-only seed discovery
Previous commit 45634a82a429c6227f809af6f4cdccdead600c90: RF Research CI 49396458380 and Mobile CI 49396458364 both completed successfully.

refineRegions extends the exact discrete Jv Gauss-Newton method to 1–4 disjoint supplied spatial regions (up to 80 cells total). Each region has independent nonnegative epsilon-infinity and static conductivity shifts; one exact derivative per scaled basis direction, regularized small normal equations, training-only full forward line search. The source split excludes reciprocal validation-site pairs. Parameter bounds de 0–20, ds 0–.8 S/m; no relaxation-pole estimation. The effective dimension uses the participation ratio of the scaled Jacobian Gram matrix, not exact numerical rank. A pruning option proposes removing regions below 5% of the maximum scaled amplitude and accepts the removal only when a new full forward prediction increases training squared residual by at most .001 of the original reference residual. Validation is not used to select updates or pruning.

Executed known-region synthetic case (two voxels each, A x=-8,-4; B x=4,8; y=z=0, 800 steps, train source 0, validation source 1, one update):
| Model | Training explained energy | Validation explained energy |
|---|---:|---:|
| Shared material coefficients | .9553012 | .7745427 |
| Independent coefficients | .9995670 | .9987215 |
| Three regions with decoy, after pruning | .9994630 | .9988751 |
Independent A estimated de=5.86050, ds=.334798 (truth 6/.35), B de=2.17148, ds=.0823392 (truth 2/.08). Four parameter effective dimension 2.443, 36 real training values. Decoy (0,8,0),(0,12,0) reduced to de=.07887, ds=0 before pruning and exactly zero after; remaining four coordinates equal known truth. This is a fixed-basis experiment, not evidence of unknown-shape recovery. No added noise, external solver or instrument.

discoverRegionSeeds greedily fits approximate Born response templates consisting of one voxel or a face-adjacent pair. All locations generated from reconstruction grid, not supplied truth. Training-only observations, positive coefficients, nonoverlapping seeds, maximum 3 regions by default, minimum per-step gain .015 of initial training energy. Uses full reference fields and selected measured sources; excludes validation-site pairs. discoverAndRefine passes these seeds into exact regional refinement, then applies explicit residual gate. Executed discovery: strong region correct; weaker region wrongly placed at (12,4,0),(12,4,4). Linear training explained energy .984768; exact refinement training .995780, validation .911452. Raw mask Dice .5 (two of four voxels correct). At the same illustrative .12 normalized residual-norm tolerance used for earlier hypothesis testing, correct known-region model receives conditional support (.03576 validation residual norm), wrong automatic model is vetoed (.29757). Not a calibrated noise budget; veto does not recover the omitted region or guarantee geometric correctness. No claim of unrestricted tomography.

Regional Inverse Lab added under Material & Ambiguity Lab, heavy runs web-only pending device testing. New regression npm run test:vascular-regions covers uniform/separate coefficients, decoy removal, wrong automatic mask and veto, validation-data mutation invariance and null. Core numerical stages executed separately; complete new combined CI not yet verified. Full-volume exact inversion, automatic geometry, broader noisy/independent cases, physical measured RF data and all existing release gates remain incomplete.


## Adaptive joint region search, shape edits and full-wave verification
Previous commit 85fb0c64b43e4f2d3c1c316faf8724cfc5b40511: RF Research CI 49401635317 and Mobile CI 49401635284 completed successfully.

adaptiveSeeds uses approximate Born columns, bounded nonnegative joint ridge fits, a shortlist of 24 single/adjacent-pair templates ranked on residuals, up to three regions by default, coordinate relocation and shared reoptimization. Each added region must reduce initial training energy fraction by at least .008. Optional maxRegionCells up to 8 (tested 6) permits connected mask grow/shrink/boundary exchange/adjacent merge moves with .001 per-voxel penalty, up to three passes by default. No general split operation or arbitrary topology optimizer. Geometry selection and coefficients use training observations only. All pairs involving the held-out physical source site are excluded from training; reciprocal port pairs counted once, colocated pairs excluded. The baseline reference is known and full. Additional sources are virtual ports on the existing six physical sites, not seven independent new antenna positions.

Known four-voxel development case, same truth as prior region experiment (two separated pairs, differing positive contrasts), 800 time steps, no added noise:
| Training ports | Real training values | Approximate fit explained energy | Dice |
|---|---:|---:|---:|
| 0 | 36 | .989410 | .5 |
| 0,2,3 | 84 | .989635 | .75 |
| 0,2,3,4,5,6,7 | 114 | .990226 | 1 |
Validation site 1 remains held out in each configuration. With the full training configuration, both masks are exactly correct, de/ds A 5.377068/.327488 vs truth 6/.35, B 1.751561/.0821865 vs truth 2/.08. No truth mask supplied. This is a known development fixture, not an independent experiment or physical spatial resolution claim. Same grid and synthetic forward model.

verifyAdaptive simulates selected model with full dispersive forward motor, canonical reciprocal-pair grouping, and declared relative residual norm threshold .12 for training and held-out data. It does not update geometry based on validation. Initial combined three-full-sweep execution timed out in the tool; selected model independently re-simulated in source subsets [0,2,3,4], [5,6,7], and [1] and sums combined over nonduplicated pairs. Executed full-wave comparison for four-voxel case: training 114 real, residual norm .0817678 (explained energy .993314); validation 42 real, residual .0741238 (explained energy .994506). Both within exploratory tolerance. Full integrated regression configured, not yet verified.

New irregular six-voxel fixture: connected 4-voxel bent contrast at (-8,0,0),(-4,0,0),(-4,4,0),(-4,4,4) and weaker two-voxel region at (8,-4,0),(8,0,0), de/ds 5/.27 and 3/.12. Single/pair restriction gives Dice .54545; optional flexible masks shrink a wrong region, Dice .6. Raw final mask misses three true voxels and includes one false voxel. Training approximate fit .987900; direct full-wave training residual .1009861, validation .1027576 (split source execution), so both within .12 despite wrong geometry. Signal-fit gate is demonstrably insufficient. This new development case is not blinded or independent.

Synthetic noise stress on the four-voxel fixture: independent Gaussian noise added to real and imaginary values, SD relative to RMS of off-site reference signal, seed 27; no instrument noise characterization. Reference RMS .0002883874 normalized field units. At .001 relative RMS, linear seed Dice .5 and fit .66676; at .003 relative RMS, Dice 0 and fit .16857. Single noise realization at each level, not statistical sensitivity or a minimum detectable contrast. No exact post-noise prediction benchmark recorded in this standalone test. Noise robustness remains failed.

Adaptive Region Lab under Regional Inverse Lab, web-only heavy computation, selectable source configuration, maximum region size, synthetic noise, raw and truth mask slices. New commands npm run test:vascular-adaptive and npm run test:vascular-adaptive-acceptance; latter uses Dice >=.8, centroid error <=4 mm and correct six-neighbor component count for synthetic masks, plus conditional forward support for clean shapes. No relaxation of existing acceptance. Aggregate release gate now includes this seventh geometry command, 13 documented release blockers. Full new CI and native testing not yet verified. No physical RF measurements, independent validation or human/medical release. Full exact voxelwise inverse remains incomplete; adaptive search uses approximate kernels and full-wave verification, not exact whole-volume derivatives.
