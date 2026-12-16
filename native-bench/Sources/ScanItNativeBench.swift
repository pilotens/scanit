import SwiftUI
import AVFoundation
import UniformTypeIdentifiers

// Research bench test only; no anatomical or clinical output.
struct ToneBlock {
    let hz: Double
    let gain: Double
    let start: Double
    let code: [Int]
}
enum BenchSignal {
    static let chip = 0.12
    static let blocks = [
        ToneBlock(hz: 1000, gain: 0.02, start: 0.35, code: [1,0,1,1,0,0,1]),
        ToneBlock(hz: 3000, gain: 0.02, start: 1.47, code: [1,1,0,0,1,0,1]),
        ToneBlock(hz: 14000, gain: 0.005, start: 2.59, code: [1,0,0,1,1,0,1]),
        ToneBlock(hz: 14000, gain: 0.005, start: 3.71, code: [1,1,0,1,0,0,1])
    ]
    static func wav(rate: Int) -> Data {
        var samples = [Int16](repeating: 0, count: rate * 5)
        for block in blocks {
            for j in block.code.indices where block.code[j] == 1 {
                let a = Int(((block.start + Double(j)*chip)*Double(rate)).rounded())
                let b = Int(((block.start + Double(j+1)*chip)*Double(rate)).rounded())
                for i in a..<b {
                    let t = Double(i-a)/Double(rate)
                    let w = min(1, min(t/0.012, Double(b-i)/Double(rate)/0.012))
                    samples[i] = Int16((32767*block.gain*w*sin(2*Double.pi*block.hz*t)).rounded())
                }
            }
        }
        var result = Data()
        func ascii(_ x: String) { result.append(contentsOf: x.utf8) }
        func u16(_ x: UInt16) { var v = x.littleEndian; withUnsafeBytes(of: &v) { result.append(contentsOf: $0) } }
        func u32(_ x: UInt32) { var v = x.littleEndian; withUnsafeBytes(of: &v) { result.append(contentsOf: $0) } }
        ascii("RIFF"); u32(UInt32(36+samples.count*2)); ascii("WAVEfmt "); u32(16)
        u16(1); u16(1); u32(UInt32(rate)); u32(UInt32(rate*2)); u16(2); u16(16)
        ascii("data"); u32(UInt32(samples.count*2))
        for x in samples { u16(UInt16(bitPattern: x)) }
        return result
    }
}
struct BlockResult: Codable {
    let hz: Int
    let block: Int
    let contrastDb: Double
    let localDb: Double
    let envelopeCorrelation: Double
    let repeatCount: Int
    let detected: Bool
}
struct BenchResult: Codable {
    let schema = "scanit.native-bench.v1"
    let timestamp: Date
    let sampleRate: Double
    let duration: Double
    let input: String
    let output: String
    let audioMode: String
    let referenceGain = 0.02
    let highFrequencyGain = 0.005
    let rms: Double
    let clippedFraction: Double
    let referencePassed: Bool
    let controlPassed: Bool
    let alignmentMs: Int?
    let bestHz: Int?
    let rows: [BlockResult]
    let rawAudioIncluded = false
}
enum BenchAnalysis {
    struct Frame { let t: Double; let a: Double; let side: Double }
    static func median(_ xs: [Double]) -> Double { let s = xs.sorted(); return s.isEmpty ? 0 : s[s.count/2] }
    static func db(_ a: Double, _ b: Double) -> Double { max(-120,min(120,20*log10(max(a,1e-12)/max(b,1e-12)))) }
    static func corr(_ a: [Double], _ b: [Double]) -> Double {
        let ma = a.reduce(0,+)/Double(a.count), mb = b.reduce(0,+)/Double(b.count)
        var xy = 0.0, xx = 0.0, yy = 0.0
        for i in a.indices { let x = a[i]-ma, y = b[i]-mb; xy += x*y; xx += x*x; yy += y*y }
        return xy/sqrt(max(1e-40,xx*yy))
    }
    static func run(_ data: [Float], fs: Double, input: String, output: String, mode: String) throws -> BenchResult {
        guard fs >= 44100, fs <= 96000, data.count >= Int(fs*5), data.count <= Int(fs*7), data.allSatisfy({ $0.isFinite }) else { throw BenchError.invalidCapture }
        let n = Int(fs*0.03), hop = Int(fs*0.01)
        let win = (0..<n).map { 0.5-0.5*cos(2*Double.pi*Double($0)/Double(n-1)) }
        let sum = win.reduce(0,+)
        let clip = Double(data.filter { abs($0) >= 0.999 }.count)/Double(data.count)
        let rms = sqrt(data.reduce(0.0) { $0 + Double($1)*Double($1) }/Double(data.count))
        var byHz = [Int:[Frame]]()
        for hz in [1000,3000,14000] {
            let refs = [hz,hz-200,hz+200].map { h in
                (win.enumerated().map { $0.element*cos(2*Double.pi*Double(h)*Double($0.offset)/fs) },
                 win.enumerated().map { $0.element*sin(2*Double.pi*Double(h)*Double($0.offset)/fs) })
            }
            var frames = [Frame]()
            for off in stride(from: 0, through: data.count-n, by: hop) {
                let amps = refs.map { ref -> Double in
                    var a = 0.0, b = 0.0
                    for j in 0..<n { let x = Double(data[off+j]); a += x*ref.0[j]; b += x*ref.1[j] }
                    return 2*hypot(a,b)/sum
                }
                frames.append(Frame(t:(Double(off)+Double(n)/2)/fs,a:amps[0],side:max(amps[1],amps[2])))
            }
            byHz[hz] = frames
        }
        func measure(_ b: ToneBlock, _ index: Int, _ lag: Double) -> BlockResult {
            let groups = b.code.indices.map { j in
                let t = b.start+Double(j)*BenchSignal.chip+lag
                return byHz[Int(b.hz),default:[]].filter { $0.t >= t+0.035 && $0.t <= t+BenchSignal.chip-0.035 }
            }
            let amps = groups.map { median($0.map(\.a)) }, side = groups.map { median($0.map(\.side)) }
            let on = b.code.indices.filter { b.code[$0] == 1 }, off = b.code.indices.filter { b.code[$0] == 0 }
            let background = median(off.map { amps[$0] })
            let count = on.filter { db(amps[$0],background) >= 10 && db(amps[$0],side[$0]) >= 10 && amps[$0] >= 1e-7 && groups[$0].count >= 3 }.count
            let correlation = corr(amps,b.code.map(Double.init))
            return BlockResult(hz:Int(b.hz),block:index,contrastDb:db(median(on.map{amps[$0]}),background),localDb:median(on.map{db(amps[$0],side[$0])}),envelopeCorrelation:correlation,repeatCount:count,detected:count == 4 && correlation >= 0.75 && clip <= 0.005 && groups.allSatisfy{$0.count >= 3})
        }
        let blocks = BenchSignal.blocks
        let candidates = (-15...55).map { i -> (Double,[BlockResult]) in
            let lag = Double(i)/100
            return (lag,[measure(blocks[0],1,lag),measure(blocks[1],2,lag)])
        }
        let best = candidates.max { a,b in
            let ac = a.1.filter(\.detected).count, bc = b.1.filter(\.detected).count
            if ac != bc { return ac < bc }
            return a.1.reduce(0){$0+$1.envelopeCorrelation} < b.1.reduce(0){$0+$1.envelopeCorrelation}
        }!
        let ref = best.1.contains(where: \.detected)
        let sham = ToneBlock(hz:14000,gain:0,start:blocks[0].start,code:blocks[0].code)
        let control = !measure(sham,0,best.0).detected
        let rows = best.1+[measure(blocks[2],3,best.0),measure(blocks[3],4,best.0)]
        let high = ref && control && rows.suffix(2).allSatisfy(\.detected)
        return BenchResult(timestamp:Date(),sampleRate:fs,duration:Double(data.count)/fs,input:input,output:output,audioMode:mode,rms:rms,clippedFraction:clip,referencePassed:ref,controlPassed:control,alignmentMs:ref ? Int((best.0*1000).rounded()) : nil,bestHz:high ? 14000 : nil,rows:rows)
    }
}
enum BenchError: LocalizedError {
    case route, invalidCapture, playback, permission
    var errorDescription: String? {
        switch self {
        case .route: return "Endast inbyggd mikrofon och högtalare är tillåtna."
        case .invalidCapture: return "Ofullständig eller ogiltig inspelning."
        case .playback: return "Uppspelning eller inspelning kunde inte starta."
        case .permission: return "Mikrofonbehörighet saknas."
        }
    }
}
@MainActor final class BenchController: ObservableObject {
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
        busy = true; result = nil; exportURL = nil
        let id = UUID(); activeID = id
        task = Task {
            do {
                guard await AVAudioApplication.requestRecordPermission() else { throw BenchError.permission }
                try Task.checkCancellation()
                try audio.setCategory(.playAndRecord,mode:measurement ? .measurement : .default,options:[.defaultToSpeaker])
                try audio.setPreferredSampleRate(48000)
                try audio.setActive(true)
                try audio.overrideOutputAudioPort(.speaker)
                guard safeRoute else { throw BenchError.route }
                let fs = audio.sampleRate
                guard fs >= 44100 && fs <= 96000 else { throw BenchError.invalidCapture }
                let input = audio.currentRoute.inputs.map{ $0.portType.rawValue }.joined(separator:",")
                let output = audio.currentRoute.outputs.map{ $0.portType.rawValue }.joined(separator:",")
                let url = FileManager.default.temporaryDirectory.appendingPathComponent("scanit-"+UUID().uuidString+".caf")
                tempURL = url
                let r = try AVAudioRecorder(url:url,settings:[AVFormatIDKey:kAudioFormatLinearPCM,AVSampleRateKey:fs,AVNumberOfChannelsKey:1,AVLinearPCMBitDepthKey:32,AVLinearPCMIsFloatKey:true])
                let p = try AVAudioPlayer(data:BenchSignal.wav(rate:Int(fs)))
                recorder = r; player = p
                guard r.prepareToRecord(),p.prepareToPlay(),r.record() else { throw BenchError.playback }
                guard p.play(atTime:p.deviceCurrentTime+0.15) else { throw BenchError.playback }
                status = "Mäter 5,6 sekunder"
                try await Task.sleep(nanoseconds:5_650_000_000)
                try Task.checkCancellation()
                guard safeRoute, r.isRecording, !p.isPlaying else { throw BenchError.invalidCapture }
                r.stop(); p.stop()
                let file = try AVAudioFile(forReading:url,commonFormat:.pcmFormatFloat32,interleaved:false)
                guard file.length > 0, file.length <= AVAudioFramePosition(fs*7), let buffer = AVAudioPCMBuffer(pcmFormat:file.processingFormat,frameCapacity:AVAudioFrameCount(file.length)) else { throw BenchError.invalidCapture }
                try file.read(into:buffer)
                guard let ch = buffer.floatChannelData?[0] else { throw BenchError.invalidCapture }
                let samples = Array(UnsafeBufferPointer(start:ch,count:Int(buffer.frameLength)))
                let actualRate = file.processingFormat.sampleRate
                cleanup()
                status = "Analyserar"
                let computed = try await Task.detached(priority:.userInitiated) { try BenchAnalysis.run(samples,fs:actualRate,input:input,output:output,mode:measurement ? "measurement" : "default") }.value
                try Task.checkCancellation()
                guard activeID == id else { return }
                let encoder = JSONEncoder(); encoder.outputFormatting = [.prettyPrinted,.sortedKeys]; encoder.dateEncodingStrategy = .iso8601
                let out = FileManager.default.temporaryDirectory.appendingPathComponent("scanit-native-"+id.uuidString+".json")
                try encoder.encode(computed).write(to:out,options:.atomic)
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
        recorder?.stop(); player?.stop(); recorder = nil; player = nil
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
                        Text("Referens: "+(r.referencePassed ? "godkänd" : "ej etablerad"))
                        Text("14 kHz: "+(r.bestHz == 14000 ? "kandidat" : "ej verifierad"))
                        Text("Ljudväg: "+r.input+" → "+r.output)
                        ForEach(r.rows,id:\.block) { row in Text("\(row.hz) Hz · \(row.repeatCount)/4 · \(row.contrastDb,specifier:"%.1f") dB") }
                    }
                }
                if let url = model.exportURL { ShareLink(item:url) { Text("Dela teknisk testfil") } }
            }.navigationTitle("ScanIt Native Bench")
        }.onChange(of:scenePhase) { _,phase in if phase != .active && model.busy { model.stop() } }
        .onReceive(NotificationCenter.default.publisher(for:AVAudioSession.interruptionNotification)) { _ in if model.busy { model.stop() } }
        .onReceive(NotificationCenter.default.publisher(for:AVAudioSession.routeChangeNotification)) { note in
            if model.busy, let raw = note.userInfo?[AVAudioSessionRouteChangeReasonKey] as? UInt,
               let reason = AVAudioSession.RouteChangeReason(rawValue:raw), [.oldDeviceUnavailable,.newDeviceAvailable,.noSuitableRouteForCategory].contains(reason) { model.stop() }
        }
    }
}
