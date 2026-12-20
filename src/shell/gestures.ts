import { backLayer, requestBack } from './back'

interface Swipe {
  move: (dx: number) => void
  end: (dx: number) => void
}

const edge = 22
const deadzone = 8

export function completesSwipe(dx: number, dy: number, elapsed: number, width: number) {
  const horizontal = Math.abs(dx)
  if (horizontal < Math.abs(dy) * 1.5) return false
  const flick = horizontal >= 38 && horizontal / Math.max(1, elapsed) > 0.52
  return flick || horizontal >= Math.min(100, width * 0.21)
}

// Foliate handles touch events inside each chapter document. Intercept only a
// deliberate rightward drag from the viewport edge, before its page pan starts.
export function bindGestures(view: Window, doc: Document, tabs?: Swipe) {
  const frame = doc.defaultView?.frameElement
  let drag: { x: number; y: number; time: number; edge: boolean; horizontal: boolean } | undefined
  const cancel = () => {
    if (drag?.horizontal && !drag.edge) tabs?.end(0)
    drag = undefined
  }
  const start = (event: TouchEvent) => {
    cancel()
    if (event.touches.length !== 1 || (view.visualViewport?.scale ?? 1) > 1) return
    const target = event.target
    if (target instanceof Element && target.closest('input,textarea,select,[contenteditable=true]')) return
    const { clientX: x, clientY: y } = event.touches[0]
    const atEdge = x + (frame?.getBoundingClientRect().left ?? 0) <= edge
    if (!atEdge && (!tabs || backLayer(doc))) return
    drag = { x, y, time: event.timeStamp, edge: atEdge, horizontal: false }
  }
  const move = (event: TouchEvent) => {
    if (!drag) return
    if (event.touches.length !== 1) return cancel()
    const { clientX, clientY } = event.touches[0]
    const dx = clientX - drag.x
    const dy = clientY - drag.y
    if (!drag.horizontal) {
      if (Math.hypot(dx, dy) < deadzone) {
        if (drag.edge && frame) event.stopPropagation()
        return
      }
      if (Math.abs(dx) < Math.abs(dy) * 1.5 || (drag.edge && dx < 0)) return cancel()
      drag.horizontal = true
    }
    if (event.cancelable) event.preventDefault()
    if (drag.edge) {
      event.stopPropagation()
    } else tabs?.move(dx)
  }
  const end = (event: TouchEvent) => {
    if (!drag?.horizontal || !event.changedTouches.length || event.touches.length) return cancel()
    const { clientX, clientY } = event.changedTouches[0]
    const dx = clientX - drag.x
    const accepted = completesSwipe(dx, clientY - drag.y, event.timeStamp - drag.time, view.innerWidth)
    const edgeSwipe = drag.edge
    drag = undefined
    if (event.cancelable) event.preventDefault()
    if (edgeSwipe) {
      event.stopPropagation()
      if (accepted && dx > 0) requestBack(view)
    } else tabs?.end(accepted ? dx : 0)
  }
  doc.addEventListener('touchstart', start, { capture: true, passive: true })
  doc.addEventListener('touchmove', move, { capture: true, passive: false })
  doc.addEventListener('touchend', end, { capture: true, passive: false })
  doc.addEventListener('touchcancel', cancel, true)
  return () => {
    doc.removeEventListener('touchstart', start, true)
    doc.removeEventListener('touchmove', move, true)
    doc.removeEventListener('touchend', end, true)
    doc.removeEventListener('touchcancel', cancel, true)
    drag = undefined
  }
}
