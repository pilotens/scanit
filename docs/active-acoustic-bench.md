# Active acoustic bench — phone-only acquisition

Branch feature/active-acoustic-bench, based on feature/vascular-lab. Open Acoustic Replay > Aktiv akustisk signaltest on the Expo web build, or serve public/acoustic-bench.html via top-level HTTPS. No external runtime dependencies or network transmission. Raw WAV and JSON export require explicit user action. No automatically saved recordings. No system identifiers exported intentionally.

This is a non-human target bench test, not a medical device or body scanner. It transmits 40 Hann-windowed 20 ms chirps (16–20 kHz), repeated every 125 ms, at digital amplitude 0.005; physical sound pressure is unknown, therefore no human contact or intentional physiological measurement. Stop on navigation, hidden tab, audio interruption or explicit cancel. Use low system volume, no headphones, keep away from ears and animals. Browser ScriptProcessor (deprecated) used as compatibility experiment; physical iPhone support and routing not established.

FFT matched filtering computes mean and variation of a periodic lag response. Timing origin is unknown; peak may be direct electrical/acoustic coupling, not reflection. No calibrated range, spatial position, blood-flow inference, or anatomical imaging. Synthetic checks distinguish two known delayed chirps, 44.1/48 kHz, silence, clipping, short capture, unsupported sampling rate and provenance. All 9 checks executed on fetched committed DSP in JS runtime; browser script syntax parsed. Run npm run test:acoustic-bench for local regression (added to mvp:check). Full Expo build, actual Safari microphone/speaker, response against physical targets, and audio exposure have not been tested; no Pages deployment or merge to main.

References for technical approach (independent implementation; no third-party source copied):
- https://github.com/yctung/LibAcousticSensing — reference mobile audio acquisition framework.
- https://github.com/Phonotonos/Phonotonos — previous author recording and passive replay study, no claim of reproduced physiological pipeline.
- https://www.sciencedirect.com/science/article/pii/S2352648323000156 — FMCW smartphone respiration research; targets external chest/abdomen motion, not organ images.
- https://www.nature.com/articles/s42003-021-01824-9 — external body surface motion using smart-speaker sonar.

Acceptance gates: test real browser permissions/routing and probe presence against physical non-human targets, then calibrate time origin and repeat at known distances with independent reference. Characterize output and review acoustic exposure before any human sensing. Any true internal imaging requires actual depth-resolved target-dependent measurements and independent anatomical ground truth; current RF simulations remain gated. No claim of an imaging MVP.
