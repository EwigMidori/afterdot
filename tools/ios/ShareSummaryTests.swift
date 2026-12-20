// swiftc src-tauri/ios-share/Sources/{BookInbox,ShareSummary}.swift tools/ios/ShareSummaryTests.swift -o /tmp/afterdot-share-tests
// /tmp/afterdot-share-tests src-tauri/ios-share/Sources
import Foundation

@main
struct ShareSummaryTests {
    static func main() throws {
        let source = URL(fileURLWithPath: CommandLine.arguments[1])
        guard let english = Bundle(url: source.appendingPathComponent("en.lproj")),
              let chinese = Bundle(url: source.appendingPathComponent("zh-Hans.lproj")) else {
            preconditionFailure("Missing localized strings")
        }

        var summary = ShareSummary()
        let saved = BookInbox.Receipt(outcome: .added, filename: "秋の夜.epub")
        summary.record(.success(saved))
        precondition(summary.status == .saved && summary.dismissesAutomatically)
        precondition(summary.detail(in: english) == "秋の夜.epub")
        precondition(NSLocalizedString(summary.status.rawValue, bundle: chinese, comment: "") == "已保存到 Afterdot")
        summary.record(.success(saved))
        summary.record(.success(.init(outcome: .duplicate, filename: "秋の夜.epub")))
        precondition(summary.status == .saved && summary.dismissesAutomatically)
        precondition(summary.detail(in: english) == "2 files saved\n1 duplicate skipped")
        precondition(summary.detail(in: chinese) == "已保存 2 本\n已跳过 1 本重复书籍")
        summary.record(.failure(.tooLarge))
        precondition(summary.status == .partial && !summary.dismissesAutomatically)
        precondition(summary.detail(in: english).contains("32 MB"))
        precondition(summary.detail(in: chinese).contains("已保存 2 本"))

        var duplicates = ShareSummary()
        let long = String(repeating: "📗", count: 52) + ".mobi"
        duplicates.record(.success(.init(outcome: .duplicate, filename: long)))
        precondition(duplicates.status == .duplicate && duplicates.dismissesAutomatically)
        precondition(duplicates.detail(in: chinese).count == 38)
        precondition(duplicates.detail(in: english).hasSuffix(".mobi"))
        duplicates.record(.success(.init(outcome: .duplicate, filename: "another.txt")))
        precondition(duplicates.detail(in: english) == "2 duplicates skipped")

        var failure = ShareSummary()
        failure.record(.failure(.unsupported))
        failure.record(.failure(.failed))
        precondition(failure.status == .failure && !failure.dismissesAutomatically)
        precondition(failure.detail(in: english).contains("TXT"))
        precondition(failure.detail(in: chinese).contains("存储空间"))
        for key in ["limit", "unavailable"] {
            let error = ShareSummary(errorKey: key)
            precondition(error.status == .failure && !error.dismissesAutomatically)
            precondition(error.detail(in: english) != key && error.detail(in: chinese) != key)
        }
    }
}
