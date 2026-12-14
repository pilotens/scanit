# ScanIt RF Research v0.8–0.9 — nonlinear inversion, dispersion, 3D and import

Research only. The project is **not complete as a physical or medical scanner**. No real human data, clinical validation, real hardware acquisition, or organ identification.

## Nonlinear 2D contrast estimation
Known background geometry, 7 virtual sensors, 1 and 1.4 GHz, 42 complex channels. Independent signed changes in relative permittivity and conductivity on 304 4 mm patches, constant increments across these two frequencies (not a general dispersion inversion). FDTD clamps physical coefficients to epsilon >=1 and sigma >=0. Approximate block Jacobian from center-field products, two parameter scales (10 and 0.4 S/m), L2 regularization, trust step and bounded increments, rerun full FDTD with updated material for each accepted iteration. No target shape, material name or center supplied to inverse. Forward/target share solver, known geometry. Split deterministically by channel, held-out channels excluded from updates; not independent physical data. Fit-based gates are heuristics, not geometric validation. Positive and negative material changes may trade off; no validated quantitative dielectric estimates.

Executed standalone, 3 updates:
| Target | Raw maximum error | Dice (50% normalized combined magnitude) | Remaining training squared error | Remaining held-out squared error |
|---|---:|---:|---:|---:|
| Shallow blood-like | 0 mm | 0.8571 | 2.66% | 8.79% |
| Deep blood-like | 4 mm | 0.3226 | 2.97% | 22.90% |
| Extended heart-like | 8.94 mm | 0.4912 | 4.39% | 37.84% |

All three pass the experimental fit criterion; the last is a wrong position by 4 mm criterion and the latter two have poor shape recovery. Position is a maximum, not anatomical centroid. Fit errors are relative squared residuals against initial reference, not accuracy.

Without the new reference-mismatch gate a +2 mm fat-shell change (no inclusion) fit both training and held-out channels; held-out squared error 20.72% of initial. New residual ceiling 0.15 rejects this case (relative residual 0.40574). Optional background selection among 8/10/12 mm candidates uses training residual only; exact 12 mm template selected, zero residual and abstention. In-model correction, not held-out independent validation. Clean reference abstains. Strong target contrasts may also be rejected; unknown background families remain untested.

## Dispersive 2D solver
Passive positive Debye relaxation approximation to the existing Gabriel Cole-Cole function, fitted over 0.3–3 GHz. 48 log-spaced training points, positive coordinate descent; epsilon_inf>=1, sigma>=0, delta>=0 and tau>0. 9 material models including air. Dense 101-point band check: largest relative epsilon error 0.5374%; largest loss error with denominator max(1,loss) 0.3767%. Approximation outside fit band not supported. Auxiliary polarization recursion is trapezoidal and coupled into E update with loss. Artificial sponge, 2D TMz, no antenna or SAR model. Separate module, not yet integrated with 2D nonlinear or 3D inverse.

Executed slab smoke tests at 1 GHz: pulse vs dispersive tone complex transfer relative difference 0.00558%; dispersive vs frozen Cole-Cole tone 0.11476%; finite fields. Coarse 2 mm vs fine 1 mm mesh, 6 ns, ratio between two probe transfer functions difference 1.6746%. One observable/geometry only; not a comprehensive convergence study or independent solver comparison. Pulse spectrum outside fit band is not validated.

## 3D vector FDTD
Homogeneous artificial phantom epsilon_r=6, sigma=0.03 S/m, 22³ cells, dx=4 mm, dt=0.006 ns, 6 virtual z-polarized point sources, 15 cross channels at 2 GHz. Vector E/H six components, sponge boundary, approximate voxel vector Born kernel, 125 image voxels on 8 mm grid. No tissue shapes, dispersion, true antennas, independent validation or volumetric shape accuracy.

Executed standalone:
| Test | Raw peak error | Relative residual | Interpretation |
|---|---:|---:|---|
| Sphere center (8,-8,8), r=8 mm | 0 mm | 0.02096 | candidate |
| Off-grid (-5,7,-9), r=7 mm, noise .002 | 3.32 mm | 0.01384 | candidate |
| Weak (0,0,16), r=4 mm, noise .003 | 13.86 mm | 0.00430 | reject with known-noise gate |
| Noise-only .003 | N/A | 0.00269 | reject |
| Clean reference | N/A | 0 | reject |

The noise gate uses the injected noise value (known only in simulation): relative residual > max(.001,3*noise), coherence >.4. Development rule, no calibrated physical sensitivity/specificity. Weak target missed. No claim of 8 mm spatial resolution.

## RF phantom data inspector
Schema scanit.rf.phantom.v1: declared synthetic or measured-phantom only; declared non-human phantom; 50-ohm complex S-parameter, [real,imaginary], ordered frequency-major then ordered TX/RX pairs; antenna xyz in mm and explicit reference frame. Calibration ID/method/reference plane/time, reference/scan/repeat sweeps with exact common calibration and sample counts. Structure and finite values checked; no authenticity or actual calibration verification. RMS complex differences and repeat residual ratio only. No inversion of imported data, no physical instrument connection, no direct conversion of simulated field values into measured S-parameters. Synthetic fixture explicitly marked. No human data use.

## Access and tests
Dashboard > RF Research (simulation) > Volume & Wave Lab. Existing Vascular labs remain accessible.
- npm run test:vascular-nonlinear
- npm run test:vascular-dispersive
- npm run test:vascular-volume
- npm run test:vascular-rf-dataset
- npm run test:vascular-research (heavy suite)

Core standalone numerical experiments run in subsets; new full CI, native device testing and complete heavy runner verification pending at commit time. v0.7 Mobile CI passed.

## Acceptance / release blockers
- Numerical research: implemented separate 2D, dispersive and 3D prototypes; integration between dispersive/3D/nonlinear inverses incomplete; independent numerical benchmark, broader grid/time convergence and boundary tests remain.
- Geometry acceptance: fail; deep/extended contrast shapes unreliable, 3D weak contrast missed, no general blind validation.
- Data ingestion: implemented structure/quality check; real calibrated instrument acquisition, phantom dataset, model alignment and inversion still missing.
- Hardware, phantom experiments, exposure engineering review and medical/clinical validation: not done. Do not deploy as body scanner, merge as a medical product, or interpret as organ images.

### Instrument-file adapter
Strict Touchstone 1.x .s2p network data subset, explicit option line, 50-ohm S parameters, RI/MA/DB, one complete frequency row (S11/S21/S12/S22); no noise section, v2.x, other port counts or impedances. Reference/scan/repeat must have identical integer-Hz frequency grids, no interpolation. Port-to-antenna mapping is explicit in the metadata antenna array order (port 1 then 2). Specification: IBIS Touchstone 2.1 (2024), pp. 6, 14–15, https://ibis.org/touchstone_ver2.1/touchstone_ver2_1.pdf.

`node scripts/import-phantom-touchstone.mjs reference.s2p scan.s2p repeat.s2p metadata.json output.json`

Metadata fields: source, subject, geometry, calibration, timestamps (reference, scan, repeat). All are user-supplied; converter does not authenticate provenance. Output creation refuses overwrite. Synthetic RI/MA/DB fixtures exercised; no real instrument file or hardware tested. Paste resulting JSON into the RF Phantom Data Inspector. No reconstruction from imported physical data yet.
