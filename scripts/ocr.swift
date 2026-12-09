// Læser tekst i billeder med macOS' indbyggede Vision. Brug: swift scripts/ocr.swift <billede> [<billede> …]
// Skriver én JSON-linje pr. billede: {"fil": "...", "tekst": "..."}. Kun macOS; ingen installation.
import Foundation
import Vision
import AppKit

for sti in CommandLine.arguments.dropFirst() {
    var tekst = ""
    if let billede = NSImage(contentsOfFile: sti), let cg = billede.cgImage(forProposedRect: nil, context: nil, hints: nil) {
        let anmod = VNRecognizeTextRequest()
        anmod.recognitionLevel = .accurate
        anmod.usesLanguageCorrection = false
        let handler = VNImageRequestHandler(cgImage: cg, options: [:])
        try? handler.perform([anmod])
        tekst = (anmod.results ?? []).compactMap { $0.topCandidates(1).first?.string }.joined(separator: "\n")
    }
    let d = try! JSONSerialization.data(withJSONObject: ["fil": sti, "tekst": tekst])
    print(String(data: d, encoding: .utf8)!)
}
