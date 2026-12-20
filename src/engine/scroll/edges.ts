import type { Paginator } from 'foliate-js/paginator.js'
import type { Section } from '../book'
import { type Boundary, chapterPull, type Direction, pullDistance, wheelIntent } from './intent'
import './edges.css'

interface Options {
  sections: Section[]
  enabled?: () => boolean
  report: (cause: unknown) => void
}

interface Drag {
  origin: Touch
  edge: Boundary
}

// Foliate delegates vertical scrolling to the WebView and replaces its iframe
// at a section boundary. Listen on both the document and the empty space below
// short chapters. Never trigger navigation from scroll/relocate/resize events.
export function bindChapterEdges(renderer: Paginator, { sections, enabled, report }: Options) {
  const first = sections.findIndex((section) => section.linear !== 'no' && section.size > 0)
  const last = sections.findLastIndex((section) => section.linear !== 'no' && section.size > 0)
  const wheel = wheelIntent()
  const hint = renderer.ownerDocument.createElement('div')
  hint.className = 'chapter-edge'
  hint.setAttribute('aria-hidden', 'true')
  const lifetime = new AbortController()
  let chapter: AbortController | undefined
  let drag: Drag | undefined
  let turning: Direction | undefined
  let arrival: Animation | undefined

  function allowed() {
    if (turning || !renderer.scrolled || enabled?.() === false) return false
    if ((renderer.ownerDocument.defaultView?.visualViewport?.scale ?? 1) > 1) return false
    const doc = renderer.getContents()[0]?.doc
    return doc?.body && doc.getSelection()?.type !== 'Range'
  }

  function boundary(): Boundary {
    const index = renderer.getContents()[0]?.index
    return {
      prev: index > first && renderer.start === 0,
      next: index < last && renderer.end >= renderer.viewSize - 2,
    }
  }

  function cancel() {
    drag = undefined
    hint.remove()
    renderer.style.removeProperty('--chapter-pull')
  }

  function turn(direction: Direction) {
    if (!allowed() || !boundary()[direction]) return
    turning = direction
    void renderer[direction]()
      .catch(report)
      .finally(() => {
        turning = undefined
      })
  }

  function start(event: TouchEvent) {
    arrival?.cancel()
    cancel()
    if (event.touches.length !== 1 || !allowed()) return
    const edge = boundary()
    if (edge.prev || edge.next) drag = { edge, origin: event.touches[0] }
  }

  function move(event: TouchEvent) {
    if (!drag) return
    if (event.touches.length !== 1 || !allowed()) return cancel()
    const pull = chapterPull(drag.origin, event.touches[0], drag.edge)
    if (!pull) {
      if (hint.isConnected) cancel()
      return
    }
    if (event.cancelable) event.preventDefault()
    const { direction, distance, ready } = pull
    const title = direction === 'next' ? '下一章' : '上一章'
    const action = ready ? '松开进入' : direction === 'next' ? '上拉进入' : '下拉进入'
    if (hint.textContent !== action + title) hint.textContent = action + title
    hint.dataset.direction = direction
    hint.dataset.ready = String(ready)
    hint.style.setProperty('--pull', String(Math.min(1, distance / pullDistance)))
    const offset = Math.min(distance * 0.85, 54 + Math.sqrt(Math.max(0, distance - pullDistance)))
    renderer.style.setProperty('--chapter-pull', `${direction === 'next' ? -offset : offset}px`)
    if (!hint.isConnected) renderer.after(hint)
  }

  function end(event: TouchEvent) {
    if (!drag) return
    const pull =
      event.changedTouches.length === 1 && hint.isConnected
        ? chapterPull(drag.origin, event.changedTouches[0], drag.edge)
        : undefined
    cancel()
    if (!pull?.ready || hint.dataset.direction !== pull.direction || event.touches.length) return
    if (event.cancelable) event.preventDefault()
    turn(pull.direction)
  }

  function onWheel(event: WheelEvent) {
    if (
      !renderer.scrolled ||
      event.ctrlKey ||
      event.shiftKey ||
      event.metaKey ||
      event.defaultPrevented ||
      Math.abs(event.deltaY) <= Math.abs(event.deltaX)
    )
      return
    if (turning) {
      if (event.cancelable) event.preventDefault()
      return
    }
    if (!allowed()) return
    const direction = event.deltaY > 0 ? 'next' : 'prev'
    const scale = event.deltaMode === 1 ? 24 : event.deltaMode === 2 ? renderer.clientHeight : 1
    // Events in the new iframe have a different time origin.
    const now = renderer.ownerDocument.defaultView?.performance.now() ?? event.timeStamp
    const result = wheel(now, event.deltaY * scale, boundary()[direction])
    if (result === 'scroll') return
    if (event.cancelable) event.preventDefault()
    if (result === 'turn') turn(direction)
  }

  function listen(target: Pick<GlobalEventHandlers, 'addEventListener'>, signal: AbortSignal) {
    target.addEventListener('touchstart', start, { signal, passive: true })
    target.addEventListener('touchmove', move, { signal, passive: false })
    target.addEventListener('touchend', end, { signal, passive: false })
    target.addEventListener('touchcancel', cancel, { signal, passive: true })
    target.addEventListener('wheel', onWheel, { signal, passive: false })
  }

  listen(renderer, lifetime.signal)
  renderer.addEventListener(
    'load',
    (event) => {
      if (!(event instanceof CustomEvent)) return
      cancel()
      chapter?.abort()
      chapter = new AbortController()
      listen(event.detail.doc, chapter.signal)
      arrival?.cancel()
      if (turning && renderer.hasAttribute('animated')) {
        const offset = turning === 'next' ? 18 : -18
        arrival = renderer.animate(
          [
            { transform: `translateY(${offset}px)`, opacity: 0.35 },
            { transform: 'none', opacity: 1 },
          ],
          { duration: 180, easing: 'ease-out' },
        )
      }
    },
    { signal: lifetime.signal },
  )
  return () => {
    arrival?.cancel()
    cancel()
    chapter?.abort()
    lifetime.abort()
  }
}
