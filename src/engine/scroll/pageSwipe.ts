import type { Paginator } from 'foliate-js/paginator.js'

interface Drag {
  origin: Touch
  time: number
  start: number
  previous: number
  moving: boolean
}

// Foliate projects the final touchmove velocity by a full page. Decide using
// the whole stroke so easing off or briefly holding at the end still works.
export function pageImpulse(dx: number, dy: number, elapsed: number, width: number) {
  const distance = Math.abs(dx)
  if (distance < 24 || distance < Math.abs(dy) * 1.35) return 0
  const drag = Math.min(80, Math.max(44, width * 0.16))
  return distance >= drag || distance / Math.max(1, elapsed) >= 0.32 ? Math.sign(dx) : 0
}

export function bindPageSwipe(surface: HTMLElement, renderer: Paginator, enabled?: () => boolean) {
  const lifetime = new AbortController()
  const view = surface.ownerDocument.defaultView
  let chapter: AbortController | undefined
  let drag: Drag | undefined
  let transition: Animation | undefined
  const horizontal = () => !renderer.scrolled && renderer.sideProp === 'width'
  const available = () => {
    if (enabled?.() === false || (view?.visualViewport?.scale ?? 1) > 1) return false
    const doc = renderer.getContents()[0]?.doc
    return doc?.body && doc.getSelection()?.type !== 'Range'
  }

  function settle(velocity: number) {
    const start = renderer.start
    const animated = renderer.hasAttribute('animated')
    // Foliate's own 300 ms snap cannot be interrupted: a second flick can
    // disappear, and closing the reader mid-snap can dereference a torn-down
    // iframe. Commit through foliate now and animate just the trailing motion.
    renderer.removeAttribute('animated')
    try {
      renderer.snap(velocity, 0)
    } finally {
      if (animated) renderer.setAttribute('animated', '')
    }
    const distance = (renderer.start - start) * (renderer.dir === 'rtl' ? -1 : 1)
    if (!animated || !distance) return
    const pages = renderer.getContents()[0]?.doc?.defaultView?.frameElement?.parentElement
    transition = pages?.animate([{ transform: `translateX(${distance}px)` }, { transform: 'none' }], {
      duration: 190,
      easing: 'cubic-bezier(0.2, 0.75, 0.24, 1)',
    })
  }

  function cancel() {
    const previous = drag
    drag = undefined
    if (!previous?.moving || !horizontal() || !renderer.size) return
    // Undo even a drag beyond half a page if the OS cancels or a pinch starts.
    const sign = renderer.dir === 'rtl' ? -1 : 1
    settle((sign * (previous.start - renderer.start)) / renderer.size)
  }

  function start(event: TouchEvent) {
    transition?.cancel()
    cancel()
    if (!horizontal() || event.touches.length !== 1 || !available()) return
    const origin = event.touches[0]
    drag = { origin, time: event.timeStamp, start: renderer.start, previous: origin.screenX, moving: false }
  }

  function move(event: TouchEvent) {
    if (!horizontal() || event.cancelBubble) return
    event.stopPropagation()
    if (!drag || event.touches.length !== 1 || !available()) return cancel()
    const point = event.touches[0]
    if (!drag.moving) {
      const dx = Math.abs(drag.origin.screenX - point.screenX)
      const dy = Math.abs(drag.origin.screenY - point.screenY)
      if (Math.max(dx, dy) < 9) return
      if (dx < dy * 1.35) return cancel()
      drag.moving = true
    }
    if (event.cancelable) event.preventDefault()
    if (renderer.hasAttribute('animated')) renderer.scrollBy(drag.previous - point.screenX, 0)
    drag.previous = point.screenX
  }

  function end(event: TouchEvent) {
    if (!horizontal() || event.cancelBubble) return
    event.stopPropagation()
    if (!drag?.moving || event.touches.length || event.changedTouches.length !== 1 || !available())
      return cancel()
    if (event.cancelable) event.preventDefault()
    const point = event.changedTouches[0]
    const turn = pageImpulse(
      drag.origin.screenX - point.screenX,
      drag.origin.screenY - point.screenY,
      event.timeStamp - drag.time,
      renderer.size,
    )
    if (!turn) return cancel()
    drag = undefined
    settle(turn)
  }

  function listen(target: Pick<GlobalEventHandlers, 'addEventListener'>, signal: AbortSignal) {
    const capture = { capture: true, signal }
    target.addEventListener('touchstart', start, { ...capture, passive: true })
    target.addEventListener('touchmove', move, { ...capture, passive: false })
    target.addEventListener('touchend', end, { ...capture, passive: false })
    target.addEventListener('touchcancel', cancel, capture)
  }

  // The physical side margins are outside foliate's iframe. Inside a chapter
  // install after the back gesture so a swipe from the left edge keeps priority.
  listen(surface, lifetime.signal)
  return {
    bindChapter(doc: Document) {
      transition?.cancel()
      chapter?.abort()
      drag = undefined
      chapter = new AbortController()
      listen(doc, chapter.signal)
    },
    destroy() {
      transition?.cancel()
      lifetime.abort()
      chapter?.abort()
      drag = undefined
    },
  }
}
