import Foundation

@main
struct CheckNativeSignal {
    static func main() throws {
        for rate in [44100, 48000] {
            let fs = Double(rate)
            let wav = BenchSignal.wav(rate:rate)
            precondition(wav.count == 44 + 10*rate)
            var capture = [Float](repeating:0, count:Int(5.6*fs))
            func measure(_ values: [Float]) throws -> BenchResult {
                try BenchAnalysis.run(values, fs:fs, input:"synthetic", output:"synthetic", mode:"offline")
            }
            let silence = try measure(capture)
            precondition(!silence.referencePassed && silence.bestHz == nil)
            for i in 0..<(5*rate) {
                let j = 44+2*i
                let raw = UInt16(wav[j]) | (UInt16(wav[j+1]) << 8)
                capture[i+Int(0.15*fs)] = Float(Int16(bitPattern:raw))/32768
            }
            let positive = try measure(capture)
            precondition(positive.bestHz == 14000 && positive.referenceCount == 2 && positive.controlPassed)
            var clipped = capture
            for i in 0..<rate/10 { clipped[i] = 1 }
            let rejected = try measure(clipped)
            precondition(!rejected.referencePassed && rejected.bestHz == nil)
            for i in 0..<Int(fs*1.5) { capture[i] = 0 }
            let partial = try measure(capture)
            precondition(partial.referenceCount == 1 && !partial.referencePassed && partial.bestHz == nil)
            print("Native DSP · \(rate) Hz · silence, two references, clipping and missing reference passed")
        }
    }
}
