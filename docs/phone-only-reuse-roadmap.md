# Phone-only research roadmap — reuse first
Date: 2026-12-15. Goal: actual measurements using the unmodified iPhone, no dedicated accessory. Anatomical imaging is not established; no diagnostic or human-exposure experimentation claims.

## Priority 1: reproduce existing acoustic research
- https://github.com/Phonotonos/Phonotonos (AGPL-3.0): MATLAB R2025a demo, DSP and Signal Processing toolboxes, DataExample/sample.wav (author recording); participant dataset unavailable. Project page https://phonotonos.github.io/. Reproduce the upstream demo on its published example before porting. Request native iOS capture implementation and data permission from authors if necessary. Record license and upstream commit; do not copy source/data into ScanIt until licensing and provenance are resolved. Acoustic Doppler is not RF or anatomical imaging.
- https://github.com/yctung/LibAcousticSensing and https://github.com/swadhin/LLAP-1: investigate existing speaker/microphone acquisition and phase processing, verify licenses, modern iOS compatibility and audio route. Do not assume legacy iOS code works unchanged.
- https://github.com/kjwan4435/OpenAcoustics: investigate synchronized audio/IMU acquisition.
- https://github.com/lifeart/echoscope: browser acoustic environment-sensing interface reference; does not establish tissue sensing.
Keep native and browser capabilities separate; browser audio processing and latency may prevent coherent acquisition. No custom active body insonation experiment until upstream parameters, acoustic exposure and device behavior have been reviewed.

## Priority 2: RF capability and observations
Phone emits radio in standard Wi-Fi/BLE/UWB operations, but transmitting is not equivalent to capturing coherent echoes. For radar, a useful observable would be complex I/Q, CSI, CIR, or calibrated phase/time of flight from a target. Standard public iOS APIs generally expose peer communication or reduced ranging results, not raw reflected waveforms.
- BLE advertising and scan RSSI: https://developer.apple.com/documentation/corebluetooth . Only consenting paired/owned peers for tests; peer signal strength is not an echo or anatomical depth. Native app required.
- UWB: https://developer.apple.com/documentation/NearbyInteraction . Compatible peer distance/direction, not raw CIR; no standalone reflective imaging.
- Wi-Fi Aware: https://developer.apple.com/documentation/WiFiAware . iPhone 12+, iOS 26+; peer communication, not raw CSI.
- Bluetooth Channel Sounding: https://developer.apple.com/videos/play/wwdc2026/369/ . iOS 27, N1 hardware, compatible accessory, app receives range/direction, not raw phase. Not a solution for a phone-only iPhone 15 Pro Max.
- https://github.com/seemoo-lab/apple_u1 (MIT): research on iPhone 11/12 iOS 13/14; abstracted distance results, no established modern-device echo acquisition.
- https://github.com/seemoo-lab/nexmon and https://github.com/seemoo-lab/nexmon_csi : firmware research; older supported hardware only as documented. Do not assume current iPhone support. No firmware modification or RF power alteration in the MVP.
- https://github.com/ZardashtKaya/rtl_tcp_ios : SDR client requires a separate radio/server, not a way to turn an iPhone into an arbitrary RF transceiver.
Optional existing compatible router as receiver may provide CSI in a separate experiment, but then not phone-only. No external hardware purchase is a prerequisite for acoustic reproduction.

## Implementation order / acceptance
1. Upstream example replay with reproducible reference outputs and declared source, license, sample rate and provenance.
2. Native iOS capability probe for available audio, IMU and supported radio APIs. Actual device test; never substitute simulated signals for hardware observations.
3. Native acoustic acquisition reproduction (after review), signal quality gate and local export; compare to upstream demo and independently acquired reference before physiological claims.
4. RF investigation: standard protocol transmission and actual receiver observables on owned devices only. Gate: obtain repeatable calibrated complex reflection-related data before connecting RF tomography. If unavailable, report blocked.
5. Sensor fusion only for measured quantities; no AI-generated anatomical map. Keep previous RF simulator and phantom MVP separate.
No medical diagnosis, organ visualization claims or physical release based on example playback or software tests.
