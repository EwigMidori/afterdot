const backEvent = 'afterdot:back'
const readerEvent = 'afterdot:reader-back'

export function requestBack(view: Window) {
  return !view.dispatchEvent(new Event(backEvent, { cancelable: true }))
}

export function requestReaderBack(view: Window) {
  return !view.dispatchEvent(new Event(readerEvent, { cancelable: true }))
}

export function bindReaderBack(view: Window, closeLayer: () => void) {
  const back = (event: Event) => {
    event.preventDefault()
    closeLayer()
  }
  view.addEventListener(readerEvent, back)
  return () => view.removeEventListener(readerEvent, back)
}

export function backLayer(doc: Document) {
  const dialog = Array.from(doc.querySelectorAll('dialog[open]')).at(-1)
  const closer = Array.from(
    (dialog ?? doc).querySelectorAll<HTMLButtonElement>('[data-dismiss-search], [data-back-layer]'),
  )
    .filter((button) => !button.closest('[inert]'))
    .at(-1)
  if (closer) return () => closer.click()
  if (dialog) return () => dialog.dispatchEvent(new Event('cancel', { cancelable: true }))
}

export function handleBackKey(view: Window, event: KeyboardEvent) {
  if (event.defaultPrevented || event.isComposing || event.ctrlKey || event.metaKey || event.shiftKey) return
  if (event.key !== 'Escape' && event.key !== 'BrowserBack' && !(event.altKey && event.key === 'ArrowLeft'))
    return
  if (event.repeat || requestBack(view)) {
    event.preventDefault()
    event.stopPropagation()
  }
}

export function bindBack(view: Window, route: () => boolean) {
  const back = (event: Event) => {
    const close = backLayer(view.document)
    if (close) close()
    else if (!route()) return
    event.preventDefault()
  }
  const key = (event: KeyboardEvent) => handleBackKey(view, event)
  view.addEventListener(backEvent, back)
  view.addEventListener('keydown', key, true)
  return () => {
    view.removeEventListener(backEvent, back)
    view.removeEventListener('keydown', key, true)
  }
}
