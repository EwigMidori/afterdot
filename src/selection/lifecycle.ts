interface ListenerState {
  cancelPending: () => void
  stopExtension: () => void
}

const bindings = new WeakMap<Document, ListenerState>()

export function registerSelection(doc: Document, state: ListenerState) {
  bindings.set(doc, state)
  return () => bindings.delete(doc)
}

export function freezeSelection(doc: Document) {
  bindings.get(doc)?.cancelPending()
  doc.getSelection()?.removeAllRanges()
}
export function stopExtension(doc: Document) {
  bindings.get(doc)?.stopExtension()
}
