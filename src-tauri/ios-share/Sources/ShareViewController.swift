import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private let status = UILabel()
    private let done = UIButton(type: .system)

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = .systemBackground
        status.text = NSLocalizedString("receiving", comment: "")
        status.numberOfLines = 0
        status.textAlignment = .center
        status.font = .preferredFont(forTextStyle: .body)
        status.adjustsFontForContentSizeCategory = true
        done.setTitle(NSLocalizedString("done", comment: ""), for: .normal)
        done.isHidden = true
        done.addTarget(self, action: #selector(close), for: .touchUpInside)

        let stack = UIStackView(arrangedSubviews: [status, done])
        stack.axis = .vertical
        stack.spacing = 16
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(stack)
        NSLayoutConstraint.activate([
            stack.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: view.layoutMarginsGuide.leadingAnchor),
            stack.trailingAnchor.constraint(equalTo: view.layoutMarginsGuide.trailingAnchor),
            done.heightAnchor.constraint(greaterThanOrEqualToConstant: 44)
        ])
        preferredContentSize = CGSize(width: 400, height: 300)
        Task {
            if let message = await receive() {
                status.text = message
                done.isHidden = false
            } else {
                close()
            }
        }
    }

    @objc private func close() {
        extensionContext?.completeRequest(returningItems: nil)
    }

    private func receive() async -> String? {
        let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
        let providers = items.flatMap { $0.attachments ?? [] }
        guard (1...BookInbox.maxBatch).contains(providers.count) else {
            return NSLocalizedString("limit", comment: "")
        }
        guard let group = Bundle.main.object(forInfoDictionaryKey: "ShareGroup") as? String,
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group),
              let inbox = try? BookInbox(container: container)
        else { return NSLocalizedString("unavailable", comment: "") }

        var added = 0
        var failures: [BookInbox.Failure: Int] = [:]
        for provider in providers {
            switch await copyBook(provider, into: inbox) {
            case .success(.added): added += 1
            case .success(.duplicate): continue
            case .failure(let reason): failures[reason, default: 0] += 1
            }
        }
        guard !failures.isEmpty else { return nil }
        var messages: [String] = []
        if added > 0 {
            messages.append(String(format: NSLocalizedString("added", comment: ""), added))
        }
        for reason in failures.keys.sorted(by: { $0.rawValue < $1.rawValue }) {
            messages.append(String(format: NSLocalizedString(reason.rawValue, comment: ""), failures[reason, default: 0]))
        }
        return messages.joined(separator: "\n")
    }

    private typealias Receipt = Result<BookInbox.Outcome, BookInbox.Failure>

    private func copyBook(_ provider: NSItemProvider, into inbox: BookInbox) async -> Receipt {
        let name = provider.suggestedName
        let supported = ["org.idpf.epub-container", "com.amazon.mobi", "com.amazon.azw3", "public.plain-text"]
        if let type = supported.first(where: { provider.hasItemConformingToTypeIdentifier($0) }) {
            // iOS deletes the temporary representation as soon as this callback returns.
            let stored = await withCheckedContinuation { continuation in
                provider.loadFileRepresentation(forTypeIdentifier: type) { url, _ in
                    continuation.resume(returning: Self.store(url, name: name, inbox: inbox))
                }
            }
            // Some providers omit the filename on the temporary representation.
            if case .failure(let reason) = stored, reason == .failed || reason == .unsupported,
               provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) {
                return await copyFileURL(provider, into: inbox)
            }
            return stored
        }
        guard provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) else { return .failure(.unsupported) }
        return await copyFileURL(provider, into: inbox)
    }

    private func copyFileURL(_ provider: NSItemProvider, into inbox: BookInbox) async -> Receipt {
        return await withCheckedContinuation { continuation in
            provider.loadItem(forTypeIdentifier: UTType.fileURL.identifier, options: nil) { item, _ in
                let url = item as? URL ?? (item as? Data).flatMap { URL(dataRepresentation: $0, relativeTo: nil) }
                continuation.resume(returning: Self.store(url, name: nil, inbox: inbox))
            }
        }
    }

    nonisolated private static func store(_ url: URL?, name: String?, inbox: BookInbox) -> Receipt {
        guard let url else { return .failure(.failed) }
        do {
            return .success(try inbox.receive(url, suggestedName: name))
        } catch let error as BookInbox.Failure {
            return .failure(error)
        } catch {
            return .failure(.failed)
        }
    }
}
