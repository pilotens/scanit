# ScanIt Phone-Only — Acoustic Replay milestone 0.1

## Reused upstream evidence and scope
Phonotonos (https://github.com/Phonotonos/Phonotonos; https://phonotonos.github.io/) publishes an AGPL-3.0 MATLAB demo and author recording. Reviewed EndToEndDemo/main.m blob fbd9175c972e31e36ed7923ece1a82fc51fe3de8 and DataExample/sample.wav blob 1b087d71aaef2e34aab7250826035771adf276c5 via GitHub contents API. Sample read for analysis, not vendored, not redistributed. No AGPL source copied. Independent generic Hann-windowed coherent demodulation implementation, not a port or equivalent of the complete Phonotonos algorithm. The source recording is real author-recorded data per upstream, not an independently verified clinical reference.

## Executed on upstream bytes
- 3,962,148 bytes, mono PCM16, 48,000 Hz, duration 41.2719166667 s.
- Demodulation at upstream nominal carrier 21 kHz; 1024 samples per nonoverlapping block; 46.875 frames/s.
- Median carrier amplitude .2956357802 relative full scale, median estimated carrier-power fraction .9999437710 (windowed amplitude approximation, clamped; not confidence or blood-flow specificity).
- RMS .1901274987; clipped fraction 0 in processed complete blocks.
- Carrier observed. Extracted amplitude, wrapped phase, unwrapped phase and phase step across frames. No blood-flow estimate, velocity, organ localization or diagnostic index.
- Synthetic known tone: PCM16 amplitude .1999874891 vs .2, phase .1499646640 vs .15 rad. Silence and 1 kHz off-carrier tone abstained. Truncated file and Nyquist carrier rejected. Numerical checks executed; combined latest Mobile CI not verified at time of writing.

## App
RF/Vascular > ScanIt Phone-Only (route /acoustic-replay). Web import of local mono PCM16 WAV 44–96 kHz, <=32 MiB and <=180 s; actual carrier analysis, phase-step plot, local JSON export. Browser microphone capability check asks permission, reports sample-rate settings, stops tracks, saves no samples and transmits no tone. It does NOT prove raw 21 kHz capture or speaker response. Native route explains web limitation. Browser/physical iPhone runtime testing pending. No new RF emission or raw RF capture.

## Reproduce with upstream sample
Download the original file from https://github.com/Phonotonos/Phonotonos/blob/main/DataExample/sample.wav (Download raw file) into a private local working folder. Run:
```sh
npm run test:acoustic-carrier
node scripts/check-acoustic-carrier.mjs /path/to/sample.wav
```
The second command checks the Git blob SHA-1 against the reviewed bytes before reporting the carrier summary. Do not commit the sample, recordings, or resulting personal signal traces. No license to redistribute the recording is assumed.
To reproduce the actual authors' algorithm separately, follow their README: MATLAB R2025a or later with DSP System Toolbox and Signal Processing Toolbox; execute EndToEndDemo/main.m in the upstream checkout. Original MATLAB pipeline includes sample rate conversion, alignment, single-bin DFT, PCG quality, adaptive nonlinearity cancellation, BEADS baseline removal and Doppler indices. MATLAB runtime not available in this task; no original end-to-end reproduction was executed. Need explicit compatible licensing for any future copied code, pinned upstream reference outputs and independent validation before claiming parity. 

## Next acceptance gates
- Run original MATLAB demo and compare intermediate signals (not merely end metrics); do not infer physiological validity from carrier detection.
- Native iOS capability probe and device capture characterization; public BLE/UWB/Wi-Fi communication is not raw target-reflection data.
- Review acoustic output/exposure and acquisition configuration before any human active sensing.
- Real repeat measurements and independent reference required before blood-flow claims. RF phantom and organ imaging release blockers unchanged.
