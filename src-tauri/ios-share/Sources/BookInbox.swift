import Darwin
import Foundation

struct BookInbox {
    enum Failure: String, Error { case unsupported, tooLarge, full, failed }
    enum Outcome { case added, duplicate }
    struct Receipt {
        let outcome: Outcome
        let filename: String
    }

    static let maxBatch = 10
    static let maxBytes = 32 * 1024 * 1024
    static let maxBooks = 100
    static let maxShelfBytes = 512 * 1024 * 1024
    let directory: URL

    init(container: URL) throws {
        let root = container.appendingPathComponent("shared-books", isDirectory: true)
        try Self.prepare(root)
        // Pin the entire batch to the shelf selected when the share sheet opened.
        let profile = try Self.profile(in: root)
        directory = root.appendingPathComponent(profile, isDirectory: true)
        try Self.prepare(directory)
    }

    private static func prepare(_ directory: URL) throws {
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let values = try directory.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
        guard values.isDirectory == true, values.isSymbolicLink == false else { throw Failure.failed }
    }

    private static func profile(in root: URL) throws -> String {
        let fd = open(root.appendingPathComponent(".profile").path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
        if fd < 0 && errno == ENOENT { return "unassigned" }
        guard fd >= 0 else { throw Failure.failed }
        let file = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        defer { try? file.close() }
        var metadata = stat()
        guard fstat(fd, &metadata) == 0, metadata.st_mode & S_IFMT == S_IFREG else { throw Failure.failed }
        let value = String(decoding: try file.read(upToCount: 3) ?? Data(), as: UTF8.self)
        return value == "en" || value == "ja" ? value : "unassigned"
    }

    static func filename(_ name: String?) -> String? {
        guard let name, !name.isEmpty, name.utf8.count <= 200,
              !name.contains("/"), !name.contains("\\"), !name.contains(":"),
              name.rangeOfCharacter(from: .controlCharacters) == nil,
              !(name as NSString).deletingPathExtension.trimmingCharacters(in: .whitespaces).isEmpty,
              ["txt", "epub", "mobi", "azw3"].contains((name as NSString).pathExtension.lowercased())
        else { return nil }
        return name
    }

    func receive(_ source: URL, suggestedName: String?) throws -> Receipt {
        guard source.isFileURL,
              let filename = Self.filename(suggestedName) ?? Self.filename(source.lastPathComponent)
        else { throw Failure.unsupported }
        let scoped = source.startAccessingSecurityScopedResource()
        defer { if scoped { source.stopAccessingSecurityScopedResource() } }
        let fd = open(source.path, O_RDONLY | O_NOFOLLOW | O_NONBLOCK)
        guard fd >= 0 else { throw Failure.failed }
        let input = FileHandle(fileDescriptor: fd, closeOnDealloc: true)
        defer { try? input.close() }
        var metadata = stat()
        guard fstat(fd, &metadata) == 0, metadata.st_mode & S_IFMT == S_IFREG,
              metadata.st_size > 0 else { throw Failure.unsupported }
        guard metadata.st_size <= Self.maxBytes else { throw Failure.tooLarge }

        let id = UUID().uuidString.lowercased()
        let partial = directory.appendingPathComponent(".part-" + id)
        let destination = directory.appendingPathComponent(id + "--" + filename)
        let outputFD = open(partial.path, O_CREAT | O_EXCL | O_WRONLY, 0o600)
        guard outputFD >= 0 else { throw Failure.failed }
        defer { try? FileManager.default.removeItem(at: partial) }
        let output = FileHandle(fileDescriptor: outputFD, closeOnDealloc: true)
        var count = 0
        while let data = try input.read(upToCount: 256 * 1024), !data.isEmpty {
            if count == 0 { try Self.checkHeader(data, filename: filename) }
            count += data.count
            guard count <= Self.maxBytes else { throw Failure.tooLarge }
            try output.write(contentsOf: data)
        }
        guard count == metadata.st_size else { throw Failure.failed }
        try output.synchronize()
        try output.close()
        let outcome = try publish(partial, to: destination, size: count)
        return Receipt(outcome: outcome, filename: filename)
    }

    private static func checkHeader(_ data: Data, filename: String) throws {
        let zip = data.starts(with: [0x50, 0x4b, 3, 4])
        switch (filename as NSString).pathExtension.lowercased() {
        case "epub": guard zip else { throw Failure.unsupported }
        case "txt": guard !zip else { throw Failure.unsupported }
        default:
            guard data.count >= 78, data[60..<68].elementsEqual("BOOKMOBI".utf8)
            else { throw Failure.unsupported }
        }
    }

    private func publish(_ partial: URL, to destination: URL, size: Int) throws -> Outcome {
        // Serialize writers across share extensions. The OS releases this lock after a crash.
        let fd = open(directory.path, O_RDONLY | O_DIRECTORY | O_NOFOLLOW)
        guard fd >= 0 else { throw Failure.failed }
        defer { close(fd) }
        guard flock(fd, LOCK_EX) == 0 else { throw Failure.failed }
        let fm = FileManager.default
        let files = try fm.contentsOfDirectory(at: directory, includingPropertiesForKeys: nil,
                                               options: .skipsHiddenFiles)
        var total = 0
        var count = 0
        for file in files where file.lastPathComponent.contains("--") {
            var metadata = stat()
            if lstat(file.path, &metadata) < 0 {
                // The main app can finish indexing and remove its copy at any time.
                if errno == ENOENT { continue }
                throw Failure.failed
            }
            guard metadata.st_mode & S_IFMT == S_IFREG else { continue }
            if metadata.st_size == size && fm.contentsEqual(atPath: partial.path, andPath: file.path) {
                return .duplicate
            }
            count += 1
            total += Int(metadata.st_size)
        }
        guard count < Self.maxBooks, total + size <= Self.maxShelfBytes else { throw Failure.full }
        try fm.moveItem(at: partial, to: destination)
        return .added
    }
}
