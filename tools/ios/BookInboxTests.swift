// swiftc src-tauri/ios-share/Sources/BookInbox.swift tools/ios/BookInboxTests.swift -o /tmp/afterdot-inbox-tests
import Foundation

@main
struct BookInboxTests {
    static func main() throws {
        let fm = FileManager.default
        let temp = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at: temp, withIntermediateDirectories: false)
        defer { try? fm.removeItem(at: temp) }
        let inbox = try BookInbox(container: temp)
        let source = temp.appendingPathComponent("読書.TXT")
        let payload = Data(repeating: 66, count: 512 * 1024 + 5)
        try payload.write(to: source)
        try inbox.receive(source, suggestedName: nil)
        try inbox.receive(source, suggestedName: nil)
        let entries = try fm.contentsOfDirectory(at: inbox.directory, includingPropertiesForKeys: nil)
        precondition(entries.count == 2)
        for path in entries {
            precondition(path.lastPathComponent.hasSuffix("--読書.TXT"))
            let bytes = try Data(contentsOf: path)
            precondition(bytes == payload)
        }
        for invalid in ["../book.epub", "book.pdf", "book:1.mobi", " .txt", "bad\nname.azw3"] {
            precondition(BookInbox.filename(invalid) == nil)
        }
        let link = temp.appendingPathComponent("symlink.epub")
        try fm.createSymbolicLink(at: link, withDestinationURL: source)
        do {
            try inbox.receive(link, suggestedName: nil)
            preconditionFailure("Symlink accepted")
        } catch BookInbox.Failure.failed {}

        let file = try FileHandle(forWritingTo: source)
        try file.truncate(atOffset: UInt64(BookInbox.maxBytes + 1))
        do {
            try inbox.receive(source, suggestedName: nil)
            preconditionFailure("Oversize book accepted")
        } catch BookInbox.Failure.tooLarge {}
        try file.truncate(atOffset: 1)
        try file.close()
        for _ in entries.count..<BookInbox.maxBooks {
            try inbox.receive(source, suggestedName: "book.azw3")
        }
        do {
            try inbox.receive(source, suggestedName: "another.mobi")
            preconditionFailure("Capacity exceeded")
        } catch BookInbox.Failure.full {}
        let names = try fm.contentsOfDirectory(atPath: inbox.directory.path)
        precondition(names.count == BookInbox.maxBooks && !names.contains { $0.hasPrefix(".part-") })
    }
}
