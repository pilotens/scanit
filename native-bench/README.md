# ScanIt native acoustic bench

Independent experimental SwiftUI iOS fallback. Uses AVAudioSession playAndRecord, explicit built-in speaker and microphone checks, AVAudioRecorder and AVAudioPlayer. Default and measurement session modes are selectable. The audible references and 14 kHz test gain match the web prototype; code patterns and thresholds are experimental. Raw audio remains temporary and is deleted after recording or cancellation. JSON export includes technical metrics and actual route only. No diagnosis or anatomical imaging.

## Build
Requires a Mac with Xcode supporting iOS 17+, and XcodeGen. From this folder, run `xcodegen generate` and open `ScanItNativeBench.xcodeproj`. For physical device testing select a valid signing team in Xcode. The unsigned CI simulator artifact cannot be installed on an iPhone. A signed native build is not yet distributed. Use the existing browser release in the meantime.
