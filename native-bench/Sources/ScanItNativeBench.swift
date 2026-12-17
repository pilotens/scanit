import SwiftUI
import UIKit
import AVFoundation
import UniformTypeIdentifiers

struct DeviceReport: Encodable {
    let captureID: UUID
    let analysis: BenchResult
    let playbackCompleted: Bool
    let inputLatencySeconds: Double
    let outputLatencySeconds: Double
    let ioBufferSeconds: Double
    let systemVolume: Float
    let rawAudioIncluded = false
}

@MainActor final class BenchController: NSObject, ObservableObject, AVAudioPlayerDelegate {
    private var confirmedEnd = false
    private var recordingActive: Bool { recorder != nil }
    private(set) var permissionPending = false
    nonisolated func audioPlayerDidFinishPlaying(_ source: AVAudioPlayer, successfully flag: Bool) {
        notePlayback(ObjectIdentifier(source), success:flag)
    }
    nonisolated func audioPlayerDecodeErrorDidOccur(_ source: AVAudioPlayer, error: Error?) {
        notePlayback(ObjectIdentifier(source), success:false)
    }
    private nonisolated func notePlayback(_ identity: ObjectIdentifier, success: Bool) {
        Task { @MainActor [weak self] in
            guard let self, let playing = self.player, ObjectIdentifier(playing) == identity else { return }
            self.confirmedEnd = success
            if !success { self.stop() }
        }
    }
    func checkRoute() {
        if recordingActive && !safeRoute { stop() }
    }
    func clearReport() {
        if let file = exportURL { try? FileManager.default.removeItem(at:file) }
        exportURL = nil
        result = nil
    }
    @Published var status = "Redo"
    @Published var busy = false
    @Published var result: BenchResult?
    @Published var exportURL: URL?
    private var recorder: AVAudioRecorder?
    private var player: AVAudioPlayer?
    private var task: Task<Void,Never>?
    private var activeID: UUID?
    private var tempURL: URL?
    private let audio = AVAudioSession.sharedInstance()
    func start(measurement: Bool) {
        guard !busy else { return }
        clearReport(); busy = true; confirmedEnd = false; status = "Begär mikrofonåtkomst"
        let id = UUID(); activeID = id
        task = Task {
            do {
                permissionPending = true
                let allowed = await AVAudioApplication.requestRecordPermission()
                permissionPending = false
                guard allowed else { throw BenchError.permission }
                // A first-use permission sheet can dismiss shortly after its callback.
                for _ in 0..<20 {
                    if UIApplication.shared.applicationState != .inactive { break }
                    try await Task.sleep(nanoseconds:50_000_000)
                }
                try Task.checkCancellation()
                guard UIApplication.shared.applicationState == .active else { throw CancellationError() }
                try audio.setCategory(.playAndRecord,mode:measurement ? .measurement : .default,options:[.defaultToSpeaker])
                try audio.setPreferredSampleRate(48000)
                try audio.setActive(true)
                try audio.overrideOutputAudioPort(.speaker)
                guard safeRoute else { throw BenchError.route }
                let fs = audio.sampleRate
                let level = audio.outputVolume
                let inputLatency = audio.inputLatency, outputLatency = audio.outputLatency
                let ioDuration = audio.ioBufferDuration
                let inputPort = audio.currentRoute.inputs.first?.uid
                let outputPort = audio.currentRoute.outputs.first?.uid
                guard level > 0 else { throw BenchError.playback }
                guard fs >= 44100 && fs <= 96000 else { throw BenchError.invalidCapture }
                let input = audio.currentRoute.inputs.map{ $0.portType.rawValue }.joined(separator:",")
                let output = audio.currentRoute.outputs.map{ $0.portType.rawValue }.joined(separator:",")
                let url = FileManager.default.temporaryDirectory.appendingPathComponent("scanit-"+UUID().uuidString+".caf")
                tempURL = url
                let r = try AVAudioRecorder(url:url,settings:[AVFormatIDKey:kAudioFormatLinearPCM,AVSampleRateKey:fs,AVNumberOfChannelsKey:1,AVLinearPCMBitDepthKey:32,AVLinearPCMIsFloatKey:true])
                let p = try AVAudioPlayer(data:BenchSignal.wav(rate:Int(fs)))
                recorder = r; player = p; p.delegate = self
                guard r.prepareToRecord(),p.prepareToPlay(),r.record() else { throw BenchError.playback }
                guard p.play(atTime:p.deviceCurrentTime+0.15) else { throw BenchError.playback }
                status = "Mäter 5,6 sekunder"
                for _ in 0..<56 {
                    try await Task.sleep(nanoseconds:100_000_000)
                    try Task.checkCancellation()
                    guard safeRoute, audio.sampleRate == fs, audio.outputVolume == level,
                          audio.currentRoute.inputs.first?.uid == inputPort,
                          audio.currentRoute.outputs.first?.uid == outputPort else { throw BenchError.routeChanged }
                }
                guard confirmedEnd, r.isRecording, !p.isPlaying else { throw BenchError.invalidCapture }
                r.stop(); p.stop()
                let file = try AVAudioFile(forReading:url,commonFormat:.pcmFormatFloat32,interleaved:false)
                guard file.length > 0, file.length <= AVAudioFramePosition(fs*7), let buffer = AVAudioPCMBuffer(pcmFormat:file.processingFormat,frameCapacity:AVAudioFrameCount(file.length)) else { throw BenchError.invalidCapture }
                try file.read(into:buffer)
                guard let ch = buffer.floatChannelData?[0] else { throw BenchError.invalidCapture }
                let samples = Array(UnsafeBufferPointer(start:ch,count:Int(buffer.frameLength)))
                let actualRate = file.processingFormat.sampleRate
                guard actualRate == fs else { throw BenchError.invalidCapture }
                cleanup()
                status = "Analyserar"
                let computed = try await Task.detached(priority:.userInitiated) { try BenchAnalysis.run(samples,fs:actualRate,input:input,output:output,mode:measurement ? "measurement" : "default") }.value
                try Task.checkCancellation()
                guard activeID == id else { return }
                let encoder = JSONEncoder(); encoder.outputFormatting = [.prettyPrinted,.sortedKeys]; encoder.dateEncodingStrategy = .iso8601
                let out = FileManager.default.temporaryDirectory.appendingPathComponent("scanit-native-"+id.uuidString+".json")
                let report = DeviceReport(captureID:id, analysis:computed, playbackCompleted:confirmedEnd,
                    inputLatencySeconds:inputLatency, outputLatencySeconds:outputLatency,
                    ioBufferSeconds:ioDuration, systemVolume:level)
                try encoder.encode(report).write(to:out,options:[.atomic,.completeFileProtection])
                result = computed; exportURL = out; status = "Test klart. Ingen anatomisk slutsats."
            } catch {
                if activeID == id { status = error is CancellationError ? "Avbrutet" : error.localizedDescription }
            }
            if activeID == id { cleanup(); busy = false; activeID = nil; task = nil }
        }
    }
    private var safeRoute: Bool {
        audio.currentRoute.inputs.count == 1 && audio.currentRoute.inputs.allSatisfy{$0.portType == .builtInMic} &&
        audio.currentRoute.outputs.count == 1 && audio.currentRoute.outputs.allSatisfy{$0.portType == .builtInSpeaker}
    }
    func stop() { task?.cancel(); cleanup(); status = "Avbrutet" }
    private func cleanup() {
        player?.delegate = nil; recorder?.stop(); player?.stop(); recorder = nil; player = nil
        if let tempURL { try? FileManager.default.removeItem(at:tempURL) }; tempURL = nil
        try? audio.setActive(false,options:.notifyOthersOnDeactivation)
    }
}
@main struct ScanItNativeBench: App {
    var body: some Scene { WindowGroup { BenchView() } }
}
struct BenchView: View {
    @StateObject private var model = BenchController()
    @State private var consent = false
    @State private var measurement = false
    @Environment(\.scenePhase) private var scenePhase
    var body: some View {
        NavigationStack {
            Form {
                Section("Bänktest mot föremål") {
                    Text("Ingen kroppsmätning. Låg systemvolym, inga hörlurar, håll borta från öron och djur. Avbryt vid obehag.")
                    Toggle("Jag har läst instruktionen",isOn:$consent)
                    Toggle("Measurement-läge (mindre signalbehandling)",isOn:$measurement).disabled(model.busy)
                    Button("Starta test") { model.start(measurement:measurement) }.disabled(!consent || model.busy)
                    Button("Avbryt",role:.destructive) { model.stop() }.disabled(!model.busy)
                    Text(model.status)
                }
                if let r = model.result {
                    Section("Teknisk analys") {
                        Text("Referenser  \(r.referenceCount)/2")
                        Text("Kontroll  "+(!r.referencePassed ? "ej bedömbar" : r.controlPassed ? "godkänd" : "underkänd"))
                        Text("Samplingsfrekvens  \(Int(r.sampleRate)) Hz")
                        Text("14 kHz: "+(r.bestHz == 14000 ? "kandidat" : "ej verifierad"))
                        Text("Ljudväg: "+r.input+" → "+r.output)
                        ForEach(r.rows,id:\.block) { row in Text("\(row.hz) Hz · \(row.repeatCount)/4 · \(row.contrastDb,specifier:"%.1f") dB") }
                    }
                }
                if let url = model.exportURL {
                    ShareLink(item:url) { Text("Dela teknisk testfil") }
                    Button("Radera resultat",role:.destructive) { model.clearReport() }
                }
            }.navigationTitle("ScanIt Ljudlabb 1.4")
        }.onChange(of:scenePhase) { _,phase in if (phase == .background || (phase == .inactive && !model.permissionPending)) && model.busy { model.stop() } }
        .onReceive(NotificationCenter.default.publisher(for:AVAudioSession.interruptionNotification)) { _ in if model.busy { model.stop() } }
        .onReceive(NotificationCenter.default.publisher(for:AVAudioSession.routeChangeNotification)) { note in
            model.checkRoute()
            if model.busy, let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
               let reason = AVAudioSession.RouteChangeReason(rawValue:raw), [.oldDeviceUnavailable,.newDeviceAvailable,.noSuitableRouteForCategory].contains(reason) { model.stop() }
        }
    }
}
