# ScanIt RF Proof of Concept / MVP 0.1

Scope: **non-human phantom research software**, not a body scanner or medical device. No phone RF acquisition. No physical RF measurement has been verified. This is intentionally a small usable MVP rather than a release of all experimental inversion methods.

## Run repository version
Install the existing Expo dependencies, then run `npm run web` and open the RF / Vascular screen > ScanIt RF MVP (route /vascular-calibrated). The four demo buttons run the calibrated solver directly; a separate JSON field accepts a scan and matching calibration library. Rejected reconstructions do not display positive candidate coordinates. Advanced research remains accessible separately. The prior Mobile CI and RF Research CI for 2b552742881bbd9106b149ccdc32d1027d6e7422 completed successfully; these UX changes require a fresh mobile build.

## Standalone proof of concept
A separate offline single-HTML build was delivered in the conversation, using a local port of the same RF dataset validator, calibrated-library inverse and algebraic fixture. It is not a built Expo release and is not hosted by GitHub. Browser UI adds local file selection, example JSON download, axial point maps with coordinate axes, synthetic truth toggle and result export. Tested in headless Chromium at 390px mobile viewport and desktop layout, with actual JS execution and downloads. Browser container blocked file:// navigation, so HTML was loaded directly into the browser test page. Safari and physical iPhone were not tested.

Executed synthetic cases: one target at (12,-12,0) mm, two targets at (-12,12,0) and (12,-12,12) mm, empty and out-of-library cases. Both positive cases recovered all expected calibration points (held-out explained energy 99.7% and 99.5%); empty and out-of-library cases abstained. Imported demo JSON, exported result JSON, rejected malformed JSON, mismatched coordinate frame and declared human subject. No external network requests during automated browser test.

## Data contract
`{scan, library}` with scanit.rf.phantom.v1 and scanit.rf.calibration-library.v1 schemas. All calibration positions must have matching declared source, coordinates, frequencies, pairs, reference plane, calibration identity and repeat reference measurements. The solver cannot authenticate physical provenance. Input limits and checks are inherited from calibratedImage. See docs/vascular-blind-phantom.md for next physical validation workflow.

## Acceptance
PoC MVP: usable synthetic demo, compatible phantom import, actual reconstruction, result/abstention, basic quality inspection. Not an anatomical imaging MVP. General shape and noise tests remain failed, full exact voxel inverse incomplete, real acquisition/calibration and independent phantom validation absent. Existing strict release gates are unchanged. No human exposure or clinical use.
