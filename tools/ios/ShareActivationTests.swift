// Pass the built ShareBooks.appex/Info.plist path to check the extension matching rule on macOS.
import Foundation

let path = CommandLine.arguments[1]
let plist = try Data(contentsOf: URL(fileURLWithPath: path))
let properties = try PropertyListSerialization.propertyList(from: plist, format: nil) as! NSDictionary
let key = "NSExtension.NSExtensionAttributes.NSExtensionActivationRule"
guard let rule = properties.value(forKeyPath: key) as? String else {
    fatalError("Missing extension activation rule")
}
let predicate = NSPredicate(format: rule)
func matches(_ files: [[String]]) -> Bool {
    let items = files.map { types in
        ["attachments": types.map { ["registeredTypeIdentifiers": [$0]] }]
    }
    return predicate.evaluate(with: ["extensionItems": items])
}

for type in ["public.file-url", "public.plain-text", "org.idpf.epub-container", "com.amazon.mobi", "com.amazon.azw3"] {
    precondition(!matches([[type]]), "Single documents should open the app")
    precondition(matches([[type, type]]))
    precondition(matches([[type], [type]]))
    precondition(matches([Array(repeating: type, count: 10)]))
    precondition(!matches([Array(repeating: type, count: 11)]))
}
precondition(!matches([]))
precondition(!matches([[]]))
precondition(!matches([["public.jpeg", "public.plain-text"]]))
