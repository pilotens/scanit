# ScanIt non-human phantom point-localization validation protocol

This is a research software workflow, not a medical-device validation protocol or authorization to expose people to RF. Only synthetic or independently measured non-human phantom datasets. No real measurement has been obtained or scored by this project.

## Responsibilities and preregistration
An independent experimental operator should retain truth and choose cases before the algorithm sees the scans. Define the calibration library, coordinate frame, probe type, acquisition/calibration provenance, repeatability and uncertainty budget, test distribution (positive targets, nulls, out-of-domain controls), and point-localization thresholds before testing. The analyst receives batch.json without truth. For a meaningful independent experiment, truth must be measured independently of the reconstructed data and the cases must not be used to tune the method. Record the solver commit and hashes of the batch and calibration artifacts in the independent experiment log. Actual instrument acquisition, safety engineering and calibration procedures are outside this software.

## Batch JSON
Schema scanit.rf.blind-batch.v1. Top-level properties: schema, library, criteria, cases.
- library: existing scanit.rf.calibration-library.v1 (same calibrated probe type and reference environment for all cases).
- criteria: pointThreshold (relative coefficient threshold), maxErrorMm (matching radius), minPointF1. Synthetic example .5, 4, .8, exploratory engineering values, not clinical or validated metrological specifications.
- cases: 1–64 unique opaque IDs; each {id,scan}, scan follows scanit.rf.phantom.v1. Source and coordinate frame must match across cases; calibration compatibility checked by existing inverse. No truth fields at batch/case level. Metadata authenticity or hidden truth embedded in labels cannot be automatically verified.
- Input files limited to 64 MiB by CLI. Existing inverse also limits channels and library size.

## Run without truth
node scripts/phantom-blind.mjs predict batch.json predictions.json

The output includes per-case candidate/abstain/invalid status, points and frozen criteria. Output refuses overwrite. The CLI prints SHA-256 of raw prediction and batch files. Record the prediction digest with an independent custodian BEFORE releasing truth. SHA-256 is integrity checking only, not a signature, timestamp or evidence that the analyst did not see truth.

## Reveal separate truth
Schema scanit.rf.blind-truth.v1. Properties: schema, source, frame, cases. Every ID appears exactly once, same coordinate frame as prediction. Each case {id,kind,points}, kind target/null/out-of-domain. A null has no points, others have nonempty independently determined positions {x,y,z} in mm. Out-of-domain controls are tested for abstention, not localization.

node scripts/phantom-blind.mjs score predictions.json RECORDED_SHA256 truth.json score.json

The CLI verifies the recorded prediction digest, refuses output overwrite, and produces case scores. One-to-one maximum-cardinality point matching within maxErrorMm; pointF1 = 2*matched/(predicted+actual). A target requires a candidate and pointF1 >= preregistered minimum. Null/out-of-domain require abstention; invalid input never counts as a true negative. Reports maximum matched distance (not minimum total-distance assignment), counts and allCasesPass. This is point-localization scoring, not segmentation Dice or anatomical validation. A passed batch does not establish sensitivity/specificity without an adequate independently designed sample, and does not authorize physical or clinical release.

## Synthetic dry run
node scripts/phantom-blind.mjs fixture demo-batch.json demo-truth.json
node scripts/phantom-blind.mjs predict demo-batch.json demo-predictions.json
node scripts/phantom-blind.mjs score demo-predictions.json RECORDED_SHA256 demo-truth.json demo-score.json

The deterministic demo deliberately generates both files together; it is not truly blinded or instrument data. Core synthetic results 4/4. Use a fresh independent measured-phantom batch for actual evaluation.

npm run test:vascular-blind-phantom tests file protocol, digest mismatch, invalid cases, wrong localization and no overwrite. Strict geometry and physical gates remain separate (npm run rf:release-check). No human use.
