# ScanIt Vascular v0.6 — tissue dielectric modeling

Research simulation only. Do not use for medical assessment, human exposure, organ identification or determining whether disease is absent.

## Material provenance
Gabriel S, Lau RW, Gabriel C. The dielectric properties of biological tissues: III. Parametric models for the dielectric spectrum of tissues. Phys Med Biol 41 (1996) 2271–2293. DOI 10.1088/0031-9155/41/11/003. Data transcribed from the CNR-IFAC WebNIR table (CC BY 4.0), https://webnir.eu/04-Dosimetry/04-Gabriel.php?lang=gb, report AL/OE-TR-1996-0037. IT'IS tissue database is a further reference. Eight tissues plus air. All relaxation time units converted to seconds. Complex relative permittivity convention e^(+jwt): epsilon* = epsilon_inf + sum(delta/(1+(j*w*tau)^(1-alpha))) - j*sigma_static/(w*epsilon0). Effective conductivity = w*epsilon0*loss. Attenuation and phase constants from complex square root. Nominal isotropic, homogeneous values; no individual tissue estimates. v0.5 reference snapshot remains separate.

## Model
Frequency-sampled 2D TMz FDTD, independently run at 0.6, 1, 1.4 GHz with frozen material parameters at each frequency. This is NOT a causal broadband dispersive time-domain solver. Default dx=2 mm, dt=.004 ns, 72x64 cells, five virtual point sources at z=-4 mm, ten cross pairs per frequency, 30 complex observations. Six excitation cycles (two-cycle ramp, last two cycles Fourier sampling). Artificial damping sponge. Two geometries: planar skin 2 mm / fat 10 mm / muscle, and schematic thorax with elliptical cortical bone and inflated lung regions. Optional elliptical inclusions replace background material. Not anatomical or patient-specific. No antenna coupling, 3D spreading calibration, independent solver or SAR. Positive magnitude of a normalized complex reference-field correlation is used for imaging; not a quantitative dielectric inverse solution. Target position not supplied to imaging. Background and target share numerical solver. 304 image cells at 4 mm spacing; not physical resolution.

Sensitivity proxy = normalized norm of reference-field dictionary column. Weighted score = raw correlation times sensitivity^0.25. Gates (development heuristics): relative residual >0.001 and <=0.05, raw coherence >=0.4, raw/weighted maxima separation <=12 mm. No probability calibration. A passing gate is not proof of correct localization. Low residual or rejection does not exclude a target.

## Executed standalone tests
| Case | Raw maximum (x,z) mm | Raw center error | Weighted maximum | Gate |
|---|---|---:|---|---|
| Blood-like inclusion (-12,28) | (-16,76) | 48.17 mm | (-12,24) | abstain: unstable |
| Blood-like inclusion (12,60) | (12,60) | 0 mm | (12,56) | candidate |
| No inclusion, fat 10→12 mm | (0,60) | N/A | (0,16) | abstain: reference mismatch |
| No inclusion, unchanged reference | zero map | N/A | zero map | abstain |
| Schematic thorax, heart-like ellipse (0,48) | (-12,56) | 14.42 mm | (-12,48) | candidate despite large error |

Only one of three targets is both gated and localized within 4 mm. Two null cases abstain. No reliable shape measurement. A separate preliminary planar heart ellipse gave a 16 mm center error before gates. Fixed development cases, no independent validation. A large combined run hit the execution limit; results above were obtained by smaller runs.

Temporal-window smoke check, planar reference at 1 GHz: 6 vs 8 excitation cycles, normalized complex cross-channel difference 0.001016 (0.102% relative L2). No spatial mesh convergence or boundary validation. No real signals.

## Absorption-only example
2 mm skin, 10 mm fat, 30 mm muscle, straight path: one-way 6.12 dB at 0.6 GHz, 7.23 at 1 GHz, 8.54 at 1.4, 12.92 at 2.4, 16.32 at 3. Round-trip doubles dB. Excludes reflection, transmission coefficients, antenna behavior and spreading. Not detection depth.

## App and test
Vascular Lab > Geometry > Fullwave > Multi-target > Tissue Simulation Lab. Material explorer and raw, weighted and sensitivity maps. npm run test:vascular-tissue is opt-in because it is computationally expensive. Full combined script not run in this session; core cases exercised separately. v0.5 Mobile CI succeeded; v0.6 complete build and iPhone performance not yet verified.

## Next gates
Mesh convergence, reference-field sensitivity normalization and physically derived complex Jacobian, independent dispersive solver with verified frequency response, nuisance and position variations, recover extended shapes under holdout tests, calibrated measured phantom-only input. Do not interpret these images as organs.
