// swiftc src-tauri/ios-share/Sources/BookInbox.swift tools/ios/BookInboxTests.swift -o /tmp/afterdot-inbox-tests
import Foundation

@main
struct BookInboxTests {
    static let fm = FileManager.default

    static func main() throws {
        let temp = fm.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try fm.createDirectory(at: temp, withIntermediateDirectories: false)
        defer { try? fm.removeItem(at: temp) }
        let source = temp.appendingPathComponent("読書.TXT")
        let payload = Data(repeating: 66, count: 512 * 1024 + 5)
        try payload.write(to: source)
        let first = try BookInbox(container: temp)
        precondition(first.directory.lastPathComponent == "unassigned")
        try receive(first, source, .added)
        try receive(first, source, .duplicate, name: "different.txt")
        let entries = try fm.contentsOfDirectory(at: first.directory, includingPropertiesForKeys: nil)
        precondition(entries.count == 1 && entries[0].lastPathComponent.hasSuffix("--読書.TXT"))
        let bytes = try Data(contentsOf: entries[0])
        precondition(bytes == payload)

        // A crash leaves only an invisible partial. Published files survive days without the app.
        let old = Date(timeIntervalSinceNow: -3 * 86400)
        try fm.setAttributes([.modificationDate: old], ofItemAtPath: entries[0].path)
        try payload.write(to: first.directory.appendingPathComponent(".part-orphan"))
        try receive(BookInbox(container: temp), source, .duplicate)
        let profile = first.directory.deletingLastPathComponent().appendingPathComponent(".profile")
        try Data("../bad".utf8).write(to: profile, options: .atomic)
        let fallback = try BookInbox(container: temp)
        precondition(fallback.directory == first.directory)

        try Data("ja".utf8).write(to: profile, options: .atomic)
        let japanese = try BookInbox(container: temp)
        try Data("en".utf8).write(to: profile, options: .atomic)
        let english = try BookInbox(container: temp)
        precondition(japanese.directory.lastPathComponent == "ja" && english.directory.lastPathComponent == "en")
        try receive(japanese, source, .added)
        try receive(english, source, .added)
        try Data("new content".utf8).write(to: source)
        try receive(japanese, source, .added)
        let names = try fm.contentsOfDirectory(atPath: japanese.directory.path)
        precondition(names.count == 2 && names.allSatisfy { $0.hasSuffix("--読書.TXT") })

        try checkInput(source, english)
        try checkLimits(temp, source, english)
    }

    static func receive(_ inbox: BookInbox, _ source: URL, _ expected: BookInbox.Outcome,
                        name: String? = nil) throws {
        let receipt = try inbox.receive(source, suggestedName: name)
        precondition(receipt.outcome == expected && receipt.filename == (name ?? source.lastPathComponent))
    }

    static func checkInput(_ source: URL, _ inbox: BookInbox) throws {
        for invalid in ["../book.epub", "book.pdf", "book:1.mobi", " .txt", "bad\nname.azw3"] {
            precondition(BookInbox.filename(invalid) == nil)
        }
        let link = source.deletingLastPathComponent().appendingPathComponent("symlink.epub")
        try fm.createSymbolicLink(at: link, withDestinationURL: source)
        do {
            _ = try inbox.receive(link, suggestedName: nil)
            preconditionFailure("Symlink accepted")
        } catch BookInbox.Failure.failed {}
        do {
            _ = try inbox.receive(source, suggestedName: "damaged.epub")
            preconditionFailure("Plain text accepted as EPUB")
        } catch BookInbox.Failure.unsupported {}
        let file = try FileHandle(forWritingTo: source)
        try file.truncate(atOffset: UInt64(BookInbox.maxBytes + 1))
        try file.close()
        do {
            _ = try inbox.receive(source, suggestedName: nil)
            preconditionFailure("Oversize book accepted")
        } catch BookInbox.Failure.tooLarge {}
    }

    static func checkLimits(_ container: URL, _ source: URL, _ inbox: BookInbox) throws {
        precondition(BookInbox.maxBatch == 10)
        for batch in 0..<2 {
            let reopened = try BookInbox(container: container)
            for n in 0..<BookInbox.maxBatch {
                try Data("book \(batch) \(n)".utf8).write(to: source)
                try receive(reopened, source, .added)
            }
        }
        let entries = try fm.contentsOfDirectory(atPath: inbox.directory.path)
        precondition(entries.count == 21 && !entries.contains { $0.hasPrefix(".part-") })
        let large = inbox.directory.appendingPathComponent("abc--large.txt")
        try Data().write(to: large)
        let handle = try FileHandle(forWritingTo: large)
        try handle.truncate(atOffset: UInt64(BookInbox.maxShelfBytes))
        try handle.close()
        try expectFull(inbox, source)
        try fm.removeItem(at: large)
        for index in entries.count..<BookInbox.maxBooks {
            try Data("item \(index)".utf8).write(to: source)
            try receive(inbox, source, .added)
        }
        try receive(inbox, source, .duplicate)
        try expectFull(inbox, source)
    }

    static func expectFull(_ inbox: BookInbox, _ source: URL) throws {
        try Data("one more".utf8).write(to: source)
        do {
            _ = try inbox.receive(source, suggestedName: nil)
            preconditionFailure("Capacity exceeded")
        } catch BookInbox.Failure.full {}
    }
}
