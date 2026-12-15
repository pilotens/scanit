import SwiftUI
import CoreBluetooth
import NearbyInteraction
import CoreMotion
import UniformTypeIdentifiers
import UIKit

struct RFReading: Codable {
    let elapsedSeconds: Double
    let emitter: Int
    let rssiDBm: Int
    let roll: Double?
    let pitch: Double?
    let yaw: Double?
    let poseAgeSeconds: Double?
}
struct RFReport: Codable {
    let schema = "scanit.rf.rssi.v1"
    let source = "CoreBluetooth.didDiscover"
    let measurement = "advertisement RSSI; not IQ, CSI, CIR or reflection"
    let anatomicalImaging = false
    let rawCoherentRF = false
    let externalEmitterRequired = true
    let captureID: UUID
    let started: Date
    let durationSeconds: Double
    let completed: Bool
    let endReason: String
    let readings: [RFReading]
}
final class RFScanner: NSObject, ObservableObject, CBCentralManagerDelegate {
    @Published private(set) var state = "Ej initierad"
    @Published private(set) var running = false
    @Published private(set) var count = 0
    @Published private(set) var latest: Int?
    @Published private(set) var report: RFReport?
    @Published private(set) var ready = false
    private var central: CBCentralManager?
    private let motion = CMMotionManager()
    private var ids: [UUID: Int] = [:]
    private var readings: [RFReading] = []
    private var startTime = 0.0
    private var started = Date()
    private var captureID = UUID()
    private var timeout: Timer?
    func prepare() {
        guard central == nil else { return }
        central = CBCentralManager(delegate: self, queue: .main)
    }
    func centralManagerDidUpdateState(_ central: CBCentralManager) {
        ready = central.state == .poweredOn
        if !ready && running { stop(reason: "Bluetooth unavailable", complete: false) }
        switch central.state {
        case .poweredOn: state = "Bluetooth redo"
        case .poweredOff: state = "Bluetooth avstängt"
        case .unauthorized: state = "Behörighet saknas"
        case .unsupported: state = "Bluetooth stöds inte"
        case .resetting: state = "Bluetooth återställs"
        default: state = "Inväntar Bluetooth"
        }
    }
    func start() {
        guard let central, ready, !running else { return }
        readings = []; ids = [:]; count = 0; latest = nil; report = nil
        captureID = UUID(); started = Date(); startTime = ProcessInfo.processInfo.systemUptime
        running = true; state = "Samlar annonserings-RSSI"
        if motion.isDeviceMotionAvailable {
            motion.deviceMotionUpdateInterval = 0.05
            motion.startDeviceMotionUpdates()
        }
        central.scanForPeripherals(withServices: nil, options: [CBCentralManagerScanOptionAllowDuplicatesKey: true])
        timeout = Timer.scheduledTimer(withTimeInterval: 30, repeats: false) { [weak self] _ in
            self?.stop(reason: "30 second window ended", complete: true)
        }
    }
    func centralManager(_ central: CBCentralManager, didDiscover peripheral: CBPeripheral, advertisementData: [String: Any], rssi RSSI: NSNumber) {
        guard running else { return }
        let value = RSSI.intValue
        guard (-127...0).contains(value) else { return }
        let elapsed = ProcessInfo.processInfo.systemUptime - startTime
        guard elapsed >= 0, elapsed <= 30.5 else { return }
        if ids[peripheral.identifier] == nil { ids[peripheral.identifier] = ids.count + 1 }
        guard let emitter = ids[peripheral.identifier] else { return }
        let pose = motion.deviceMotion
        let age = pose.map { ProcessInfo.processInfo.systemUptime - $0.timestamp }
        let valid = age.map { $0 >= 0 && $0 <= 0.25 } ?? false
        readings.append(RFReading(elapsedSeconds: elapsed, emitter: emitter, rssiDBm: value,
            roll: valid ? pose?.attitude.roll : nil, pitch: valid ? pose?.attitude.pitch : nil,
            yaw: valid ? pose?.attitude.yaw : nil, poseAgeSeconds: valid ? age : nil))
        latest = value; count = readings.count
        if count >= 20000 { stop(reason: "Sample cap", complete: false) }
    }
    func stop(reason: String = "User stopped", complete: Bool = false) {
        guard running else { return }
        running = false; timeout?.invalidate(); timeout = nil
        central?.stopScan(); motion.stopDeviceMotionUpdates()
        let duration = ProcessInfo.processInfo.systemUptime - startTime
        report = RFReport(captureID: captureID, started: started, durationSeconds: duration,
            completed: complete && duration >= 29, endReason: reason, readings: readings)
        ids.removeAll()
        state = readings.isEmpty ? "Inga radiosändare observerades" : "Insamling avslutad"
    }
}
struct RFDocument: FileDocument {
    static var readableContentTypes: [UTType] { [.json] }
    var data: Data
    init(data: Data) { self.data = data }
    init(configuration: ReadConfiguration) throws {
        guard let bytes = configuration.file.regularFileContents else { throw CocoaError(.fileReadCorruptFile) }
        data = bytes
    }
    func fileWrapper(configuration: WriteConfiguration) throws -> FileWrapper { FileWrapper(regularFileWithContents: data) }
}
@main struct ScanItRFApp: App {
    var body: some Scene { WindowGroup { RFView() } }
}
struct RFView: View {
    @StateObject private var scanner = RFScanner()
    @Environment(\.scenePhase) private var phase
    @State private var document: RFDocument?
    @State private var exporting = false
    @State private var exportError = ""
    var body: some View {
        NavigationStack {
            List {
                Section("Radiokapacitet") {
                    Text("UWB avstånd: " + (NISession.deviceCapabilities.supportsPreciseDistanceMeasurement ? "stöds" : "saknas"))
                    Text("UWB riktning: " + (NISession.deviceCapabilities.supportsDirectionMeasurement ? "stöds" : "saknas"))
                    Text("Rå I/Q, CSI och CIR: ej exponerade i denna app")
                }
                Section("RF-insamling") {
                    Text("Bluetooth-annonser från befintliga sändare i omgivningen. Inte egen ekomätning eller kroppsskanning.")
                    Button("Aktivera Bluetooth") { scanner.prepare() }.disabled(scanner.ready || scanner.running)
                    Text(scanner.state)
                    Button("Samla i 30 sekunder") { scanner.start() }.disabled(!scanner.ready || scanner.running)
                    Button("Avbryt") { scanner.stop() }.disabled(!scanner.running)
                    Text("Sampel: \(scanner.count)")
                    if let latest = scanner.latest { Text("Senaste RSSI: \(latest) dBm") }
                    if let report = scanner.report {
                        Text(report.completed ? "Tidsfönster slutfört" : "Avbruten mätning")
                        Text("Sändare: \(Set(report.readings.map(\.emitter)).count)")
                        Button("Exportera JSON lokalt") {
                            do {
                                let encoder = JSONEncoder()
                                encoder.dateEncodingStrategy = .iso8601
                                encoder.outputFormatting = [.prettyPrinted, .sortedKeys]
                                document = RFDocument(data: try encoder.encode(report))
                                exporting = true
                            } catch { exportError = error.localizedDescription }
                        }
                    }
                    if !exportError.isEmpty { Text(exportError) }
                }
                Section("Begränsning") {
                    Text("RSSI är signalstyrka från andra enheter. Det saknas fas, frekvenskanal och ekots gångtid. Telefonen kan inte använda dessa värden som anatomisk bild.")
                    Text("Inga enhetsnamn, MAC-adresser, annonsinnehåll eller permanenta identifierare exporteras.")
                }
            }.navigationTitle("ScanIt RF Lab")
        }
        .onChange(of: phase) { newPhase in
            if newPhase != .active { scanner.stop(reason: "App left foreground") }
        }
        .fileExporter(isPresented: $exporting, document: document, contentType: .json, defaultFilename: "scanit-rf") { result in
            if case .failure(let error) = result { exportError = error.localizedDescription }
        }
    }
}
