import { useLayoutEffect, useRef } from 'react'

// Hide only the text behind the sheet. Resizing the reader would repaginate it.
export function usePaperFade() {
  const panel = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    const sheet = panel.current?.closest('dialog')
    const reading = sheet?.closest<HTMLElement>('.reading')
    const view = sheet?.ownerDocument.defaultView
    if (!sheet || !reading || !view?.ResizeObserver) return
    const resize = new view.ResizeObserver(() => {
      reading.style.setProperty('--sheet-height', `${sheet.offsetHeight}px`)
    })
    resize.observe(sheet)
    return () => {
      resize.disconnect()
      reading.style.removeProperty('--sheet-height')
    }
  }, [])
  return panel
}
