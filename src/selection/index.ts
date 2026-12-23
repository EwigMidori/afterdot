import { createSelectionState, type SelectionStateOptions } from './gestureState'
import { addStyles, removeHighlight } from './highlights'
import { freezeSelection, registerSelection, stopExtension } from './lifecycle'

export { createSelectionBridge } from './bridge'
export { freezeSelection } from './lifecycle'
export type { Lookup } from './text'

export function clearSelection(doc: Document) {
  stopExtension(doc)
  freezeSelection(doc)
  removeHighlight(doc)
}

export function bindSelection(doc: Document, options: SelectionStateOptions): () => void {
  const removeStyles = addStyles(doc)
  const controller = createSelectionState(doc, options)
  const unregister = registerSelection(doc, {
    cancelPending: controller.cancel,
    stopExtension: () => options.bridge?.reset(),
  })

  doc.addEventListener('pointerdown', controller.start)
  doc.addEventListener('pointermove', controller.move)
  doc.addEventListener('pointerup', controller.finish)
  doc.addEventListener('pointercancel', controller.abort)
  doc.addEventListener('selectionchange', controller.selectionChanged)
  doc.addEventListener('click', controller.click)
  doc.addEventListener('contextmenu', controller.contextMenu)
  return () => {
    doc.removeEventListener('pointerdown', controller.start)
    doc.removeEventListener('pointermove', controller.move)
    doc.removeEventListener('pointerup', controller.finish)
    doc.removeEventListener('pointercancel', controller.abort)
    doc.removeEventListener('selectionchange', controller.selectionChanged)
    doc.removeEventListener('click', controller.click)
    doc.removeEventListener('contextmenu', controller.contextMenu)
    options.bridge?.detach(doc)
    freezeSelection(doc)
    removeHighlight(doc)
    unregister()
    removeStyles()
  }
}
