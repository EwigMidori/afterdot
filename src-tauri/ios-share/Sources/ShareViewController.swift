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
        preferredContentSize = CGSize(width: 400, height: 230)
        Task {
            status.text = await receive()
            done.isHidden = false
        }
    }

    @objc private func close() {
        extensionContext?.completeRequest(returningItems: nil)
    }

    private func receive() async -> String {
        let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
        let providers = items.flatMap { $0.attachments ?? [] }
        guard (1...BookInbox.maxBooks).contains(providers.count) else {
            return NSLocalizedString("limit", comment: "")
        }
        guard let group = Bundle.main.object(forInfoDictionaryKey: "ShareGroup") as? String,
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group),
              let inbox = try? BookInbox(container: container)
        else { return NSLocalizedString("unavailable", comment: "") }

        var accepted = 0
        for provider in providers {
            if await copyBook(provider, into: inbox) { accepted += 1 }
        }
        let result = accepted > 0 ? String(format: NSLocalizedString("received", comment: ""), accepted) : ""
        if providers.count == accepted { return result }
        return result + "\n" + String(format: NSLocalizedString("failed", comment: ""), providers.count - accepted)
    }

    private func copyBook(_ provider: NSItemProvider, into inbox: BookInbox) async -> Bool {
        let name = provider.suggestedName
        let supported = ["org.idpf.epub-container", "com.amazon.mobi", "com.amazon.azw3", "public.plain-text"]
        if let type = supported.first(where: { provider.hasItemConformingToTypeIdentifier($0) }) {
            // iOS deletes the temporary representation as soon as this callback returns.
            let stored = await withCheckedContinuation { continuation in
                provider.loadFileRepresentation(forTypeIdentifier: type) { url, _ in
                    continuation.resume(returning: Self.store(url, name: name, inbox: inbox))
                }
            }
            if stored { return true }
        }
        guard provider.hasItemConformingToTypeIdentifier(UTType.fileURL.identifier) else { return false }
        return await withCheckedContinuation { continuation in
            provider.loadItem(forTypeIdentifier: UTType.fileURL.identifier, options: nil) { item, _ in
                let url = item as? URL ?? (item as? Data).flatMap { URL(dataRepresentation: $0, relativeTo: nil) }
                continuation.resume(returning: Self.store(url, name: nil, inbox: inbox))
            }
        }
    }

    nonisolated private static func store(_ url: URL?, name: String?, inbox: BookInbox) -> Bool {
        guard let url else { return false }
        do {
            try inbox.receive(url, suggestedName: name)
            return true
        } catch {
            return false
        }
    }
}
