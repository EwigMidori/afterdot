import Foundation

struct ShareSummary {
    typealias Result = Swift.Result<BookInbox.Receipt, BookInbox.Failure>
    enum Status: String { case saved, duplicate, partial, failure }

    private var added = 0
    private var duplicates = 0
    private var singleName: String?
    private var failures: [BookInbox.Failure: Int] = [:]
    private let errorKey: String?

    init(errorKey: String? = nil) {
        self.errorKey = errorKey
    }

    mutating func record(_ result: Result) {
        switch result {
        case .success(let receipt):
            singleName = receipt.filename
            switch receipt.outcome {
            case .added: added += 1
            case .duplicate: duplicates += 1
            }
        case .failure(let reason):
            failures[reason, default: 0] += 1
        }
    }

    var status: Status {
        if added + duplicates == 0 { return .failure }
        if !failures.isEmpty { return .partial }
        return added == 0 ? .duplicate : .saved
    }

    var dismissesAutomatically: Bool {
        status == .saved || status == .duplicate
    }

    func detail(in bundle: Bundle = .main) -> String {
        if let errorKey { return NSLocalizedString(errorKey, bundle: bundle, comment: "") }
        if dismissesAutomatically, added + duplicates == 1, let singleName {
            return singleName.count <= 38 ? singleName : String(singleName.prefix(29)) + "…" + singleName.suffix(8)
        }
        func count(_ key: String, _ value: Int) -> String {
            let key = value == 1 ? key + ".one" : key
            return String(format: NSLocalizedString(key, bundle: bundle, comment: ""), value)
        }
        var lines = [String]()
        if added > 0 { lines.append(count("added", added)) }
        if duplicates > 0 { lines.append(count("repeated", duplicates)) }
        for reason in failures.keys.sorted(by: { $0.rawValue < $1.rawValue }) {
            let message = NSLocalizedString(reason.rawValue, bundle: bundle, comment: "")
            lines.append(String(format: message, failures[reason, default: 0]))
        }
        return lines.joined(separator: "\n")
    }
}
