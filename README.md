# ScanIt

ScanIt is an early mobile research platform for developing spatially tracked multimodal body imaging with ultrasound, microwave/RF, motion sensing, and explicit measurement provenance.

The current repository contains a runnable **Expo/React Native prototype**, a web acoustic bench and a separate iOS bench. Motion, microphone and camera experiments use actual phone sensor input when the user grants access. Wearable, RF and imaging demonstrations use simulated values. It does not diagnose, predict, or exclude myocardial infarction or any other medical condition.


## Acoustic bench 1.4.1

[Web lab](https://pilotens.github.io/scanit/acoustic-mvp.html?v=1.4.1) · [Test protocol](docs/acoustic-bench.md) · [Native iOS](native-bench/README.md)

Use a quiet desk with a stationary object at low system volume, away from ears, bodies and animals. Disconnect external audio. No headphones. Stop on discomfort. Digital level is not a calibrated sound pressure level. Do not use for medical decisions.

Open the lab from the dashboard. The silent self-check exercises the detector without opening a microphone. The two AUTO methods then use a separate WAV player or Web Audio. Both use the same coded signal. A browser playback event confirms a software event only. A 14 kHz candidate is a detected tone, not an isolated echo. The web app cannot identify the physical speaker with certainty.

The normal test export contains technical values only. The session export and WAV include raw microphone sound. Keep those files private. No automatic uploads or GitHub credentials are used by the lab.

## Current mobile scope

- Swedish dashboard for wearable vitals and personal baseline
- Guided extended scan workflow
- Modular interfaces for wearable and RF sensor providers
- Simulated fusion of ECG/PPG/SpO₂-style data and RF observations
- Scan history, sensor inventory, research settings, and safety wording
- Multimodal imaging contracts for ultrasound, microwave, UWB/mmWave, pose tracking, voxels, confidence, and provenance
- Deterministic evidence-grid reconstruction baseline and synthetic chest-sweep generator

## Technology

- Expo SDK 57
- React Native 0.86
- React 19.2
- TypeScript
- Expo Router

Expo Router is used because Expo recommends it for new Expo applications and it provides file-based routing across Android, iOS, and web.

## Run locally

```bash
npm install
npm run start
```

Then open the project in Expo Go, an emulator, or the web target.

## Validation

```bash
npm run typecheck
npm run lint
npm run mvp:check
```

## Important boundaries

- Wearable, RF and imaging dashboard values are simulated. The sensor labs label their inputs separately.
- RF visualizations represent relative signal response, not verified anatomy.
- The LLM layer is not implemented as a raw biosignal classifier.
- Future medical claims require clinical validation and regulatory assessment.

## Project documentation

- [Architecture](docs/ARCHITECTURE.md)
- [Data model](docs/DATA_MODEL.md)
- [Roadmap](docs/ROADMAP.md)
- [Multimodal imaging architecture](docs/IMAGING_ARCHITECTURE.md)
- [Hardware handoff](docs/HARDWARE_HANDOFF.md)

## iPhone 15 Pro Max — Expo Go phone-only mode

The `/phone-sensors` route uses the iPhone's real accelerometer via `expo-sensors`. It records a 15-second movement/vibration window and reports raw-signal summary statistics. It does **not** image internal anatomy, measure ECG, or diagnose disease. The separate `/imaging` route remains explicitly synthetic.

To launch on a physical iPhone:

```bash
npm install
npx expo start --tunnel
```

Install Expo Go on the phone and scan the terminal QR code. The developer computer must remain running during the session. Expo Go must support the project's Expo SDK; if not, align the SDK with the currently supported Expo Go version or build a development client.

There is no remote phone installation from GitHub alone.

## Sharing browser motion measurements

The browser `/phone-sensors` route records **60 seconds** after a two-second
countdown. The same target drives the timer, instructions and completion checks.
Exports retain the requested duration separately from the actual sensor span;
one second of tolerance allows for the first and last sensor delivery. Older
history entries retain their original durations.

Screen Wake Lock is requested in the Start button gesture, before awaiting motion
permission, and held through preparation and recording. The app observes release
events, makes one bounded automatic recovery attempt, and offers a retry if the
browser refuses. Stop, error, cancellation and navigation release protection,
including any request that resolves late. No audio or video workaround is used.
Open the page in Safari and keep it visible. iOS/browser power settings can refuse
a wake lock; the page then shows a warning and manual auto-lock guidance.

Leaving the page or locking the screen ends the capture as interrupted. Such an
export has `protocol.interrupted: true` and `completeCapture: false`, even if its
elapsed sensor span reaches the duration target. It is never silently resumed as
an uninterrupted measurement.

On the web `/phone-sensors` route, **Kopiera kort resultat** copies a compact JSON
summary of the latest measurement. It contains signal quality, capture details,
SCG/GCG/RESP findings and comparison summaries. Raw sample arrays, waveform data
and historical reports are excluded, so collecting more measurements does not
make the clipboard result grow. The timestamp identifies when the measurement
finished. Missing channels remain explicitly unavailable.

**Spara fullständig JSON** downloads the complete export, including every captured
accelerometer/gyroscope sample and locally stored measurement history. Attach this
file for analysis of a particular moment or to reprocess the time series. Neither
action uploads data automatically. If clipboard access is blocked, the compact
result is shown in a selectable field for manual copying.

The full export retains the existing accelerometer rounding (milliseconds and five
decimal places for acceleration) and the original gyroscope serialization. The
`multimodal.accelerationStartMs` offset aligns acceleration elapsed times with the
session clock. The current `exploratoryScg` event and gap timestamps are absolute
`performance.now()` delivery times; subtract `multimodal.sessionOriginMs` to express
them relative to the current session. Historical reports retain their own clocks;
the current session origin does not apply to their timestamps.
The compact export rounds summary numbers for readability and is not suitable for
exact-time waveform analysis. All physiological interpretations remain exploratory.

Run the export/duration regression checks with `npm run test:exports` and the
wake-lock lifecycle checks with `npm run test:wake`. Both run as part of
`npm run mvp:check` in CI and before the GitHub Pages deployment. These checks do
not replace an on-device Safari test of physical screen auto-lock behavior.

