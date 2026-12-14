# ScanIt Vascular v0.5 — multi-target inversion
Synthetic research only; not an anatomical or clinical scanner.

## Methods
v0.4 multi-static FDTD supports 0–4 circular dielectric inclusions with an otherwise unchanged solver. The projected reference-field inverse system has 210 real entries (105 complex pairs) and 304 image cells. Positive L1-regularized accelerated proximal gradient inversion (120 iterations, normalized columns, lambda=0.1 times maximum positive correlation). Output is normalized sparse coefficient magnitude, not permittivity, anatomy, size or confidence. Candidate selection: local maximum, relative magnitude >=0.18, minimum spacing 12 mm, maximum four candidates. Independent inversions on alternating frequency subsets share the full-channel nuisance projection, hence are not statistically independent. A candidate must recur within 8 mm in both subsets. Global acceptance additionally requires relative residual >=0.006 and explained residual-energy fraction >=0.35. Otherwise abstain; never infer that a physical target is absent. Agreement map is a local minimum of normalized coefficient maps with 8 mm neighborhood support, not a probability or calibrated uncertainty interval.

Thresholds selected using development cases; subsequent stress tests are not independent population validation. Existing background projection uses +/-2 mm layer shift templates. New 4 mm case is outside that basis but was already known from v0.4. No automatic broad motion compensation or calibrated noise model.

## Executed standalone experiments
One-to-one matching of candidate centers to truth within 4 mm, maximizing matched count then minimizing error.
| Case | Truth count | Matched | Extra | Mean matched error mm |
|---|---:|---:|---:|---:|
| Two | 2 | 2 | 0 | 2 |
| Same depth | 2 | 2 | 0 | 0 |
| Three | 3 | 3 | 0 | 1.33 |
| 12 mm separation | 2 | 2 | 0 | 0 |
| +4 mm shift null | 0 | 0 | 0 | N/A |
| Noise null | 0 | 0 | 0 | N/A |
| Shift + noise, two | 2 | 2 | 0 | 2 |
| Weak deep target | 1 | 0 | 0 | N/A |
| Unequal contrast stress | 2 | 1 | 0 | 4 |
| 8 mm separation stress | 2 | 1 | 0 | 4 |
| Strong noise null | 0 | 0 | 0 | N/A |
| Clean null | 0 | 0 | 0 | N/A |

13/16 targets matched, 3 missed, no extras in these fixed cases; 4/4 null cases abstain. Mean position error among matched targets 20/13=1.54 mm; excludes misses. No sensitivity, specificity, physical resolution or clinical accuracy claim. The 8 mm case is constrained by the 12 mm minimum spacing rule; it does not demonstrate a hardware resolution limit. Weak target (residual 0.00162, fit .987) abstains despite high fit. No reliable shape/diameter reconstruction in this module. Passing regression floor is NOT acceptance.

## Tissue reference library
src/vascular/tissue-reference.json contains 11 nominal entries from Table 1 of Sensors 2024, 24(17), 5784, https://doi.org/10.3390/s24175784 (CC BY 4.0; data transcribed as a subset). IT'IS dielectric database https://itis.swiss/virtual-population/tissue-properties/database/dielectric-properties is the reference for extending frequency-dependent properties. The snapshot is at 2.4 GHz only and is deliberately NOT connected to the broadband FDTD solver. A dispersive material implementation, finer mesh, numerical convergence, material verification and independent phantom validation are required. No human exposure.

## Next gates
- Joint nuisance/contrast inversion with channel-held-out residuals, wider motion and calibration perturbations, explicit abstention.
- Reduce minimum separation and evaluate resolution/unequal-amplitude failures using blinded independent phantoms.
- Dispersive tissue parameters and independent solver/grid/time convergence.
- Recover extended shapes with spatial regularization and test geometry, not only peak positions.
- Real calibrated phantom RF data contract and validation before any human use.

Run npm run test:vascular-tomography. Standalone algorithms executed; full current repository CI/native device tests not yet verified. Previous v0.4 Mobile CI passed.
