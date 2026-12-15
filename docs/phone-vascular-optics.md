# ScanIt phone-only vascular optics — research milestone

Goal: investigate accessible camera/acoustic measurements on an ordinary iPhone, without any extra hardware. This is not a medical device, vascular image, perfusion measurement, plaque detector or stenosis screening tool.

## Run
Use the existing Expo web app from this branch and select "Öppna optisk kärlforskning", or serve public/vascular-optics.html directly on a trusted HTTPS origin. It has no third-party runtime dependency. Safari permission and physical iPhone performance have not yet been verified. GitHub source view is not a runnable camera app; no GitHub Pages deployment or main merge was performed.

## Implemented
- Camera preview and normalized red-green spectral contrast (not multispectral reconstruction or vein segmentation).
- 25-second tiled RGB acquisition, 8 × 6 tiles, timestamped per-frame measurements, coarse temporal luminance-change metric.
- POS-inspired full-window normalized chrominance projection, linear detrending and Hann-weighted spectral search (0.7–3.2 Hz); not a validated or exact implementation of the original sliding-window POS method.
- Abstains for short captures, irregular sampling, large luminance changes, poor exposure, inadequate signal or disagreement across tiles. Heatmap encodes within-capture relative periodic color amplitude, not blood flow, clinical perfusion or quantitative cross-session comparisons. There is no skin segmentation, rigid registration, optical calibration or proof of physiological origin; lighting/motion can still mimic a result.
- Reuses ScanIt's existing src/acoustic/carrier.js WAV decoding and 21 kHz carrier demodulation, embedded to keep the page standalone. Local WAV replay only, no active acoustic emission on people and no Doppler velocity estimation. Optical and acoustic evidence remain separate; no claim of co-registration or fused anatomy. Existing RF and acoustic bench research preserved on branch, not added to this screen.
- Local JSON export only after user action; no automatic upload or storage. No exported photos or video; RGB time series may still be sensitive. Camera stops on tab hide or page exit.

## Research and reuse
1. Smartphone imaging of subcutaneous veins, DOI 10.1002/lsm.22949, https://pubmed.ncbi.nlm.nih.gov/29873404/ — motivates red/green contrast; this independent normalized ratio is not a reproduction of their full algorithm.
2. Wang et al., Algorithmic Principles of Remote PPG, DOI 10.1109/TBME.2016.2609282; https://github.com/ubicomplab/rPPG-Toolbox and https://github.com/phuselab/pyVHR — reference methods and future benchmark frameworks. No external source code copied in optical module.
3. https://pmc.ncbi.nlm.nih.gov/articles/PMC6797647/ — open remote heart rate imaging research; basis for spatial color measurement, not an absolute perfusion metric.
4. https://phonotonos.github.io/ and https://github.com/Phonotonos/Phonotonos — public AGPL-3.0 MATLAB implementation and author WAV. Reuses prior independent ScanIt carrier implementation; no third-party code or recordings copied or redistributed. Full published pipeline (including nonlinear cancellation, baseline removal and Doppler indices) is not ported. User may independently obtain the author sample for replay.

## Validation
10 synthetic assertions executed using the implemented browser algorithm: known 1.2 Hz modulation, flat input, large motion proxy, short window, contrast ordering, saturation, repeated timestamp, dark input, and no anatomical claims. Browser JS syntax parsed. npm run test:vascular-optics is integrated into mvp:check. No real human camera data, optical reference measurement, full Expo build, Safari runtime, active acoustic exposure or clinical validation completed here.

Next acceptance criteria: real Safari acquisition under stable illumination, repeatability and artifact challenge on non-human optical test targets, independent optical reference on an appropriately approved study, reference rPPG evaluation with licensed data, and blinded comparisons with duplex ultrasound before any clinical or anatomical claim. No result can exclude a blocked artery. 
