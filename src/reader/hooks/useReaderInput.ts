import type { ReaderSession } from '../../engine/reader'
import type { Lookup } from '../../selection'
import { bindReaderBack, handleBackKey } from '../../shell/back'

export interface ReaderInputState {
  flow: 'paginated' | 'scrolled'
  blocked: boolean
  leave: () => void
  lookup: Lookup | null
  tools: boolean
  blank: () => void
  extension?: 'next' | 'prev'
}

interface ReaderInputOptions {
  view: Window
  root: HTMLElement
  getState: () => ReaderInputState
  getSession: () => ReaderSession | undefined
  getActiveDoc: () => Document | null
  close: () => void
  showTools: (visible: boolean) => void
}

const wheelThrottleMs = 300
const wheelThreshold = 2

export function bindReaderInput({
  view,
  root,
  getState,
  getSession,
  getActiveDoc,
  close,
  showTools,
}: ReaderInputOptions) {
  let wheelTime = -Infinity
  const unbindBack = bindReaderBack(view, () => {
    const current = getState()
    if (current.blocked) return
    if (current.lookup || current.extension || getActiveDoc()?.getSelection()?.type === 'Range') close()
    else if (current.tools) showTools(false)
    else if (!getSession()?.returnFromLink()) current.leave()
  })

  const key = (e: KeyboardEvent) => {
    const current = getState()
    if (e.currentTarget !== view) handleBackKey(view, e)
    if (current.blocked || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return
    if (e.target instanceof HTMLInputElement || (e.key === ' ' && e.target instanceof HTMLButtonElement))
      return
    if (e.key === 'm' || (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement))) {
      current.blank()
      return
    }
    if (['ArrowRight', 'PageDown', ' '].includes(e.key)) {
      e.preventDefault()
      close()
      getSession()?.next()
    }
    if (['ArrowLeft', 'PageUp'].includes(e.key)) {
      e.preventDefault()
      close()
      getSession()?.prev()
    }
  }

  const wheel = (event: WheelEvent) => {
    if (getState().flow !== 'paginated' || event.ctrlKey) return
    const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX
    if (!delta) return
    event.preventDefault()
    const now = performance.now()
    if (now - wheelTime < wheelThrottleMs || Math.abs(delta) < wheelThreshold) return
    wheelTime = now
    close()
    if (delta > 0) getSession()?.next()
    else getSession()?.prev()
  }

  // Side margins lie outside the chapter iframe. Give them the same
  // behavior as a tap on empty space inside the chapter.
  const tapMargin = (event: MouseEvent) => {
    const current = getState()
    if (event.target === root && !current.blocked) current.blank()
  }

  view.addEventListener('keydown', key)
  root.addEventListener('click', tapMargin)
  root.addEventListener('wheel', wheel, { passive: false })

  return {
    bindDocument(doc: Document) {
      doc.addEventListener('keydown', key)
      doc.addEventListener('wheel', wheel, { passive: false })
      return () => {
        doc.removeEventListener('keydown', key)
        doc.removeEventListener('wheel', wheel)
      }
    },
    dispose() {
      view.removeEventListener('keydown', key)
      root.removeEventListener('click', tapMargin)
      unbindBack()
      root.removeEventListener('wheel', wheel)
    },
  }
}
