import Foundation
import Darwin

struct BookInbox {
    enum Failure: Error { case unsupported, tooLarge, full, failed }
    static let formats = ["txt", "epub", "mobi", "azw3"]
    static let maxBooks = 10
    static let maxBytes = 32 * 1024 * 1024
    let directory: URL

    init(container: URL) throws {
        directory = container.appendingPathComponent("shared-books", isDirectory: true)
        try FileManager.default.createDirectory(at: directory, withIntermediateDirectories: true)
        let values = try directory.resourceValues(forKeys: [.isDirectoryKey, .isSymbolicLinkKey])
        guard values.isDirectory == true, values.isSymbolicLink == false else { throw Failure.failed }
    }

    static func filename(_ name: String?) -> String? {
        guard let name, !name.isEmpty, name.utf8.count <= 200,
              !name.contains("/"), !name.contains("\\"), !name.contains(":"),
              name.rangeOfCharacter(from: .controlCharacters) == nil,
              !(name as NSString).deletingPathExtension.trimmingCharacters(in: .whitespaces).isEmpty,
              formats.contains((name as NSString).pathExtension.lowercased()) else { return nil }
        return name
    }

    func receive(_ source: URL, suggestedName: String?) throws {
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
        let queued = try FileManager.default.contentsOfDirectory(atPath: directory.path)
            .filter { !$0.hasPrefix(".") && $0.contains("--") }
        guard queued.count < Self.maxBooks else { throw Failure.full }

        let id = UUID().uuidString.lowercased()
        let partial = directory.appendingPathComponent(".part-" + id)
        let destination = directory.appendingPathComponent(id + "--" + filename)
        let outputFD = open(partial.path, O_CREAT | O_EXCL | O_WRONLY, 0o600)
        guard outputFD >= 0 else { throw Failure.failed }
        defer { try? FileManager.default.removeItem(at: partial) }
        let output = FileHandle(fileDescriptor: outputFD, closeOnDealloc: true)
        var count = 0
        while let data = try input.read(upToCount: 256 * 1024), !data.isEmpty {
            count += data.count
            guard count <= Self.maxBytes else { throw Failure.tooLarge }
            try output.write(contentsOf: data)
        }
        try output.close()
        guard count == metadata.st_size else { throw Failure.failed }
        try FileManager.default.moveItem(at: partial, to: destination)
    }
}
