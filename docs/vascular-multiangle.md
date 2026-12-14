# ScanIt Vascular v0.7 — multi-angle and complex material-template inverse

Research simulation only. No human exposure, anatomical or clinical claims.

## Implementation
v0.6 narrowband FDTD extended with a bounded 96 x 88 mm schematic phantom surrounded by air (rectangular shell; skin/fat by nearest boundary; simplified bone/lung regions). At dx=2 mm the existing computational grid is 72 x 64. Same phantom for the compared views. Front geometry: 5 virtual point antennas at z=-4 mm. Front-plus-sides: 7 virtual antennas (3 anterior and 4 lateral at x=±52 mm). Both use frequencies 1 and 1.4 GHz, 6 excitation cycles, 10 or 21 cross pairs per frequency (20 or 42 complex observations). This comparison changes the angular coverage AND the number of sources and channels; not a controlled isolated angular effect. Artificial sponge boundaries, point sources, frozen frequency-specific dielectric parameters; no calibrated antennas, true dispersion in the time domain, or independent numerical convergence.

New signed complex material-template Jacobian from the discrete electric field update (linearized Born-like reference-field response). Template includes changes in permittivity and conductivity at each frequency relative to the background pixel. Reciprocity for additive field sources is simplified here because all sensors are in air. The candidate material is supplied to the inverse; it is not inferred or identified. For the experiments the correct material template was supplied. No claim of blind tissue classification or shape recovery.

Normalized signed real projection yields a score; model sensitivity is dictionary column norm normalized within each geometry; weighted score multiplies by sensitivity^0.15. Development gates: relative residual >0.001 and <=0.05, raw score >=0.35, raw/weighted maximum distance <=12 mm. Same arbitrary residual ceiling across geometries; can reject genuine contrasts when additional side measurements increase signal response. No probability calibration.

Ambiguity map: each normalized real-stacked material-template column compared against every other defined column at least 12 mm away; largest nonnegative dot product. Low values suggest less similar distant signatures within this idealized dictionary. Not a physical resolution measurement or statistical uncertainty map. Sensitivities normalized separately; cannot compare absolute gains from the normalized maps.

## Executed standalone results (bounded phantom, same geometry and data for old/new per view)
| Target | View | Old raw error mm | New raw error mm | New gate |
|---|---|---:|---:|---|
| Shallow blood | front | 0 | 0 | candidate |
| Shallow blood | front+sides | 0 | 0 | candidate |
| Deep blood | front | 0 | 5.66 | candidate (wrong by 4 mm tolerance) |
| Deep blood | front+sides | 0 | 4 | abstain (residual 0.07868) |
| Heart-like ellipse | front | 12.65 | 12.65 | candidate (wrong) |
| Heart-like ellipse | front+sides | 8.94 | 17.89 | abstain (residual 0.10514) |

Clean null and fat-shell shift 10→12 mm without inclusion both abstain for both views. Across six positive view/case combinations only 2 are both accepted and within 4 mm; 2 inaccurate accepted, 2 abstentions. These are three targets repeated with two geometries, not six independent biological samples. All four negative view/case combinations abstain. No general improvement in localization over v0.6 correlation on this data. No validated shape/diameter estimate. The bounded phantom differs from v0.6 planar case; raw results cannot be interpreted as a longitudinal accuracy improvement.

For shallow target relative difference 1.17% front vs 3.64% front+sides. Deep 0.72% vs 7.87%. Relative difference uses different channel sets and different reference energies, not absolute received power or SNR.

Blood-template ambiguity median: front 0.65790, front+sides 0.57067 (13.3% lower). At shallow target 0.53981 -> 0.38597; at deep target 0.54541 -> 0.83807 (worse). Each map 304 defined pixels, 4 mm grid. This illustrates geometry-dependent ambiguity, not real-world resolution.

## Numerical derivative verification
Single cell (0,32), 1 GHz, front+sides, small delta relative permittivity 0.1 and delta conductivity 0.001 S/m. Compare complex linearized prediction to actual finite-perturbation FDTD response across 21 cross channels. Relative L2 error 0.035074 (3.51%), signed normalized coherence 0.999585, predicted-to-observed norm ratio 0.979572. This checks local sign/phase/gain at one point only, not a fully validated Jacobian for large contrasts or other tissues.

## Tests and next gates
npm run test:vascular-multiangle (opt-in heavy computation; core experiments executed separately, complete script not run in this session). v0.6 Mobile CI succeeded. v0.7 complete build and device checks not yet verified.
Next: repeat small-perturbation derivative checks across locations, frequencies and step sizes; mesh/time and boundary convergence; matched channel-count comparisons and calibrated noise weighting; estimate permittivity/conductivity without known material; regularized iterative nonlinear updating and shape tests; genuine dispersive solver with independent validation. No real RF input or medical use.
