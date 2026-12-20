import type { Paginator } from 'foliate-js/paginator.js'

interface Drag {
  origin: Touch
  time: number
  pan?: Pan
}

interface Pan {
  pages: HTMLElement
  width: number
  sign: number
  min: number
  max: number
  origin: number
  offset: number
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

  function stopTransition() {
    if (!transition) return
    transition.onfinish = null
    transition.cancel()
    transition = undefined
  }

  function resetMotion() {
    stopTransition()
    drag?.pan?.pages.style.removeProperty('transform')
    drag = undefined
  }

  function beginPan(): Pan | undefined {
    const pages = renderer.getContents()[0]?.doc.defaultView?.frameElement?.parentElement
    const width = renderer.size
    if (!pages || !width) return
    const transform = transition && view?.getComputedStyle(pages).transform
    const origin = transform && transform !== 'none' ? new DOMMatrixReadOnly(transform).m41 : 0
    stopTransition()
    const sign = renderer.dir === 'rtl' ? -1 : 1
    const previous = renderer.atStart ? 0 : width
    const next = renderer.atEnd ? 0 : width
    return {
      pages,
      width,
      sign,
      min: -(sign === 1 ? next : previous),
      max: sign === 1 ? previous : next,
      origin,
      offset: origin,
    }
  }

  function settle(pan: Pan, velocity = 0) {
    const { pages, sign, offset } = pan
    pages.style.removeProperty('transform')
    if (!horizontal() || !pages.isConnected) return
    const animated = renderer.hasAttribute('animated')
    let distance = offset
    if (velocity) {
      const start = renderer.start
      // Commit the anchor once. Foliate's own scroll animation runs on the
      // main thread and cannot be interrupted by another swipe.
      renderer.removeAttribute('animated')
      try {
        renderer.snap(velocity, 0)
      } finally {
        if (animated) renderer.setAttribute('animated', '')
      }
      distance += (renderer.start - start) * sign
    }
    if (!animated || Math.abs(distance) < 0.5) return
    transition = pages.animate([{ transform: `translate3d(${distance}px, 0, 0)` }, { transform: 'none' }], {
      duration: 190,
      easing: 'cubic-bezier(0.2, 0.75, 0.24, 1)',
    })
    transition.onfinish = () => {
      transition = undefined
    }
  }

  function cancel() {
    const pan = drag?.pan
    drag = undefined
    if (pan) settle(pan)
  }

  function start(event: TouchEvent) {
    cancel()
    if (!horizontal() || event.touches.length !== 1 || !available()) return
    drag = { origin: event.touches[0], time: event.timeStamp }
  }

  function move(event: TouchEvent) {
    if (!horizontal() || event.cancelBubble) return
    event.stopPropagation()
    if (!drag || event.touches.length !== 1 || !available()) return cancel()
    const point = event.touches[0]
    const dx = point.screenX - drag.origin.screenX
    if (!drag.pan) {
      const dy = Math.abs(drag.origin.screenY - point.screenY)
      if (Math.max(Math.abs(dx), dy) < 9) return
      if (Math.abs(dx) < dy * 1.35) return cancel()
      drag.pan = beginPan()
    }
    const pan = drag.pan
    if (!pan) return cancel()
    if (event.cancelable) event.preventDefault()
    if (renderer.hasAttribute('animated')) {
      // Absolute displacement avoids rounded incremental scroll offsets and
      // leaves the chapter's layout and scroll listeners idle during the drag.
      pan.offset = Math.max(pan.min, Math.min(pan.max, pan.origin + dx))
      pan.pages.style.transform = `translate3d(${pan.offset}px, 0, 0)`
    }
  }

  function end(event: TouchEvent) {
    if (!horizontal() || event.cancelBubble) return
    event.stopPropagation()
    if (!drag?.pan || event.touches.length || event.changedTouches.length !== 1 || !available())
      return cancel()
    if (event.cancelable) event.preventDefault()
    const point = event.changedTouches[0]
    const turn = pageImpulse(
      drag.origin.screenX - point.screenX,
      drag.origin.screenY - point.screenY,
      event.timeStamp - drag.time,
      drag.pan.width,
    )
    if (!turn) return cancel()
    const pan = drag.pan
    drag = undefined
    settle(pan, turn)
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
  renderer.addEventListener('relocate', resetMotion, { signal: lifetime.signal })
  return {
    bindChapter(doc: Document) {
      resetMotion()
      chapter?.abort()
      chapter = new AbortController()
      listen(doc, chapter.signal)
    },
    destroy() {
      resetMotion()
      lifetime.abort()
      chapter?.abort()
    },
  }
}
