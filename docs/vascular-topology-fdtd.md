# ScanIt Vascular v0.3 — topology and independent forward solver

## Centerline and topology
Zhang-Suen thinning on the 3 mm reconstruction mask. Graph with diagonal edges suppressed when an orthogonal route exists, short terminal spur pruning (<=6 mm). Connected components, terminal nodes, junction clusters, total graph length and cycle rank (edges - vertices + components). No automatic gap filling. A cycle in these tree-shaped test scenarios is an error. Junction count is a cluster count, not a validated anatomical branch count.

Equivalent diameter is only offered for a single elongated, unbranched mask and skeleton with two endpoints. PCA projected extent L including pixel support; capsule area A = L*d - (1-pi/4)*d^2, solve for d. Assumes approximately straight constant-width capsule. Not a local or physiological diameter. No value for branch/null scenarios.

Executed standalone synthetic cases:
| Scenario | Seed | Nominal mm | Equivalent mm | Error mm | Ends/junctions/cycles |
|---|---:|---:|---:|---:|---|
| straight | 1 | 10 | 9.48 | 0.52 | 2/0/0 |
| wide | 2 | 16 | 14.62 | 1.38 | 2/0/0 |
| branch | 3 | N/A | N/A | N/A | 2/2/1 (FAIL) |
| deep | 4 | 10 | 9.31 | 0.69 | 2/0/0 |
| null | 5 | N/A | N/A | N/A | 0/0/0 |
| branch stress | 6 | N/A | N/A | N/A | 3/1/0 |
| straight stress | 81 | 10 | 9.07 | 0.93 | 2/0/0 |
| wide stress | 82 | 16 | 13.92 | 2.08 (FAIL) | 2/0/0 |
| branch stress | 83 | N/A | N/A | N/A | 3/1/0 |
| null stress | 84 | N/A | N/A | N/A | 0/0/0 |

Five diameter cases: 4 within +/-2 mm. Ten graph cases: 9 correct endpoint/junction/cycle/component counts; not full spatial topology verification. Thresholds/regression floors are exploratory. Four new seeds are stress cases, not a genuinely independent validation cohort. A passing CI regression floor does NOT mean acceptance passed. Baseline v0.2 local thickness and new equivalent diameter are different estimators, not directly interchangeable.

## Independent forward solver
Standalone normalized 2D TMz Yee-style FDTD implementation, separate from analytical reconstruction dictionary. 100x80 cells, 2 mm grid, dt=0.004 ns, 1000 steps by default. Relative permeability 1, homogeneous relative permittivity 1 or 4 in tested cases, optional circular inclusion with relative permittivity 8 and conductivity 0.05 S/m in the eps=4 case. Ricker excitation centered at 2 GHz. Artificial damping sponge rather than validated PML. No real tissue geometry, antenna coupling, quantitative calibrated S-parameters or SAR calculation.

Smoke tests executed in standalone JavaScript: 60 mm path, measured differential onset delay 0.200 ns (expected 0.20014 ns); normalized inclusion-vs-reference receiver RMS difference 27.78% of reference RMS; identical reference residual exactly zero; finite fields. Onset uses a relative threshold, not a calibrated travel time. These checks do not establish numerical convergence or tissue accuracy.

The independent solver is NOT yet connected to the inverse engine: it currently outputs time-domain traces at two receivers. Next: grid convergence, boundary reflection tests, multiple antenna sources, complex frequency-domain background-subtracted data with calibrated forward/inverse conventions, then blind inclusion reconstructions. No claim of physical imaging.

## Running
npm run test:vascular-topology
npm run test:vascular-fdtd

Full native device testing and new CI result not verified in the standalone execution session. Research simulation only.
