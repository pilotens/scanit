# ScanIt native acoustic bench

Independent experimental SwiftUI iOS fallback. Uses AVAudioSession playAndRecord, explicit built-in speaker and microphone checks, AVAudioRecorder and AVAudioPlayer. Default and measurement session modes are selectable. The audible references and 14 kHz test gain match the web prototype; code patterns and thresholds are experimental. Raw audio remains temporary and is deleted after recording or cancellation. JSON export includes technical metrics and actual route only. No diagnosis or anatomical imaging.

## Build
Requires a Mac with Xcode supporting iOS 17+, and XcodeGen. From this folder, run `xcodegen generate` and open `ScanItNativeBench.xcodeproj`. For physical device testing select a valid signing team in Xcode. The unsigned CI simulator artifact cannot be installed on an iPhone. A signed native build is not yet distributed. Use the existing browser release in the meantime.

## Release 1.4

A run requires continuous built-in input and output, stable volume, the original sample rate and a successful AVAudioPlayer delegate callback. Both reference blocks must pass. The exported report identifies the capture, route, timing and processing mode. It never contains audio. The delay is a coarse alignment estimate, not propagation time.

Run `node scripts/check-native-signal.mjs` from the repository root with Swift installed. The checks use a synthetic loopback at 44.1 and 48 kHz. A simulator build or a synthetic pass cannot verify the phone's speaker and microphone.

On a signed device use a quiet desk with a stationary object, low system volume and no headphones or Bluetooth audio. Never use on the body. Compare default and measurement modes without moving the phone. Keep reports separate. Cancel once during capture and repeat with an interruption. Neither should yield a report. A valid bench observation needs 2/2 references, a clear control and two complete 14 kHz blocks. This tests coupling only.
