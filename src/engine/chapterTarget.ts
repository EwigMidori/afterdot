// WebView can wrap an iframe target in a different realm even from the
// chapter's window. Check the DOM operation we need, not its constructor.
export function isChapterElement(target: EventTarget | null): target is Element {
  return target !== null && 'closest' in target && typeof target.closest === 'function'
}
