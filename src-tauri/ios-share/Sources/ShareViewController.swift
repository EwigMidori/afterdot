import UIKit
import UniformTypeIdentifiers

final class ShareViewController: UIViewController {
    private let icon = UIImageView()
    private let status = UILabel()
    private let detail = UILabel()
    private let done = UIButton(type: .system)
    private var summary: ShareSummary?
    private var visible = false
    private var hostActive = true
    private var finishing = false
    private var dismissal: Task<Void, Never>?

    override func viewDidLoad() {
        super.viewDidLoad()
        configureView()
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(pause), name: .NSExtensionHostWillResignActive, object: nil)
        center.addObserver(self, selector: #selector(pause), name: .NSExtensionHostDidEnterBackground, object: nil)
        center.addObserver(self, selector: #selector(resume), name: .NSExtensionHostDidBecomeActive, object: nil)
        Task { show(await receive()) }
    }

    private func configureView() {
        view.backgroundColor = .systemBackground
        icon.contentMode = .scaleAspectFit
        icon.preferredSymbolConfiguration = UIImage.SymbolConfiguration(pointSize: 48, weight: .medium)
        icon.isAccessibilityElement = false
        icon.isHidden = true
        status.text = NSLocalizedString("receiving", comment: "")
        status.accessibilityIdentifier = "share.status"
        status.font = UIFontMetrics(forTextStyle: .title2).scaledFont(for: .systemFont(ofSize: 22, weight: .semibold))
        status.accessibilityTraits.insert(.header)
        detail.font = .preferredFont(forTextStyle: .body)
        detail.textColor = .secondaryLabel
        detail.accessibilityIdentifier = "share.detail"
        detail.isHidden = true
        for label in [status, detail] {
            label.numberOfLines = 0
            label.textAlignment = .center
            label.adjustsFontForContentSizeCategory = true
        }
        done.configuration = .tinted()
        done.configuration?.cornerStyle = .capsule
        done.configuration?.title = NSLocalizedString("done", comment: "")
        done.isHidden = true
        done.addTarget(self, action: #selector(close), for: .touchUpInside)

        let scroll = UIScrollView()
        let stack = UIStackView(arrangedSubviews: [icon, status, detail, done])
        stack.axis = .vertical
        stack.spacing = 8
        stack.setCustomSpacing(16, after: icon)
        stack.setCustomSpacing(20, after: detail)
        scroll.translatesAutoresizingMaskIntoConstraints = false
        stack.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(scroll)
        scroll.addSubview(stack)

        let content = scroll.contentLayoutGuide
        let frame = scroll.frameLayoutGuide
        let safe = view.safeAreaLayoutGuide
        let fit = content.heightAnchor.constraint(equalTo: frame.heightAnchor)
        fit.priority = .defaultLow
        let buttonHeight = done.heightAnchor.constraint(greaterThanOrEqualToConstant: 44)
        buttonHeight.priority = .defaultHigh
        NSLayoutConstraint.activate([
            scroll.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            scroll.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
            scroll.topAnchor.constraint(equalTo: safe.topAnchor),
            scroll.bottomAnchor.constraint(equalTo: safe.bottomAnchor),
            content.widthAnchor.constraint(equalTo: frame.widthAnchor),
            content.heightAnchor.constraint(greaterThanOrEqualTo: frame.heightAnchor),
            fit,
            stack.centerYAnchor.constraint(equalTo: content.centerYAnchor),
            stack.leadingAnchor.constraint(equalTo: content.leadingAnchor, constant: 24),
            stack.trailingAnchor.constraint(equalTo: content.trailingAnchor, constant: -24),
            stack.topAnchor.constraint(greaterThanOrEqualTo: content.topAnchor, constant: 24),
            buttonHeight
        ])
        preferredContentSize = CGSize(width: 400, height: 262)
    }

    private func show(_ result: ShareSummary) {
        summary = result
        let success = result.dismissesAutomatically
        icon.image = UIImage(systemName: success ? "checkmark.circle.fill" : "exclamationmark.triangle.fill")
        icon.tintColor = success ? .systemGreen : .systemOrange
        icon.isHidden = false
        status.text = NSLocalizedString(result.status.rawValue, comment: "")
        detail.text = result.detail()
        detail.isHidden = false
        done.isHidden = success
        if !success || traitCollection.preferredContentSizeCategory.isAccessibilityCategory {
            preferredContentSize = CGSize(width: 400, height: 424)
        }
        view.layoutIfNeeded()
        presentFeedback()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        visible = true
        presentFeedback()
    }

    override func viewWillDisappear(_ animated: Bool) {
        super.viewWillDisappear(animated)
        visible = false
        cancelDismissal()
    }

    @objc private func pause() {
        hostActive = false
        cancelDismissal()
    }

    @objc private func resume() {
        hostActive = true
        presentFeedback()
    }

    private func cancelDismissal() {
        dismissal?.cancel()
        dismissal = nil
    }

    private func presentFeedback() {
        guard visible, hostActive, !finishing, dismissal == nil, let summary else { return }
        let voiceOver = UIAccessibility.isVoiceOverRunning
        if voiceOver {
            let message = [status.text, detail.text].compactMap { $0 }.joined(separator: "\n")
            UIAccessibility.post(notification: .announcement, argument: message)
        }
        guard summary.dismissesAutomatically else { return }
        // The provider may finish before presentation. Count only time visible in the active host.
        dismissal = Task { [weak self] in
            do {
                try await Task.sleep(for: .milliseconds(voiceOver ? 5000 : 1600))
            } catch { return }
            guard !Task.isCancelled, let self, self.visible, self.hostActive else { return }
            self.close()
        }
    }

    @objc private func close() {
        guard !finishing else { return }
        finishing = true
        cancelDismissal()
        extensionContext?.completeRequest(returningItems: nil)
    }

    private func receive() async -> ShareSummary {
        let items = extensionContext?.inputItems as? [NSExtensionItem] ?? []
        let providers = items.flatMap { $0.attachments ?? [] }
        guard (1...BookInbox.maxBatch).contains(providers.count) else {
            return ShareSummary(errorKey: "limit")
        }
        guard let group = Bundle.main.object(forInfoDictionaryKey: "ShareGroup") as? String,
              let container = FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: group),
              let inbox = try? BookInbox(container: container)
        else { return ShareSummary(errorKey: "unavailable") }

        var summary = ShareSummary()
        for provider in providers {
            summary.record(await copyBook(provider, into: inbox))
        }
        return summary
    }

    private func copyBook(_ provider: NSItemProvider, into inbox: BookInbox) async -> ShareSummary.Result {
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

    private func copyFileURL(_ provider: NSItemProvider, into inbox: BookInbox) async -> ShareSummary.Result {
        return await withCheckedContinuation { continuation in
            provider.loadItem(forTypeIdentifier: UTType.fileURL.identifier, options: nil) { item, _ in
                let url = item as? URL ?? (item as? Data).flatMap { URL(dataRepresentation: $0, relativeTo: nil) }
                continuation.resume(returning: Self.store(url, name: nil, inbox: inbox))
            }
        }
    }

    nonisolated private static func store(_ url: URL?, name: String?, inbox: BookInbox) -> ShareSummary.Result {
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
