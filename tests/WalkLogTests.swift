import Foundation

@main
struct WalkLogTests {
    static func main() throws {
        let path = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        defer { try? FileManager.default.removeItem(at: path) }
        try Data().write(to: path)
        let file = try WalkLog.open(path)
        for t in 1...3600 { try WalkLog.append(["timestamp": t, "speed": 1.2], to: file) }
        let (initial, offset) = try WalkLog.read(path, from: 0)
        precondition(initial.count == 3600)
        try file.write(contentsOf: Data("{\"timestamp\":".utf8))
        try file.close()
        let (partial, position) = try WalkLog.read(path, from: offset)
        precondition(partial.isEmpty && position == offset)
        let next = try WalkLog.open(path)
        try WalkLog.append(["timestamp": 3602, "segmentStart": true], to: next)
        try next.close()
        let (delta, end) = try WalkLog.read(path, from: offset)
        precondition(delta.count == 1 && delta[0]["timestamp"] as? Int == 3602)
        let (all, total) = try WalkLog.read(path, from: 0)
        precondition(all.count == 3601 && total == end)
        let (empty, unchanged) = try WalkLog.read(path, from: end)
        precondition(empty.isEmpty && unchanged == end)
        print("PASS native Swift log, interrupted tail, resume and incremental reads")
    }
}
