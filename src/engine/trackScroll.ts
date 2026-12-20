import type { Paginator } from 'foliate-js/paginator.js'
import type { Section } from './book'
import { bindChapterEdges } from './scroll/edges'

// The pinned paginator suppresses the first debounced scroll after an anchor
// change. If the user only scrolls once, flush its position before leaving.
export function trackScroll(
  renderer: Paginator,
  report: (cause: unknown) => void,
  sections: Section[],
  enabled?: () => boolean,
) {
  const listen = new AbortController()
  const stopEdges = bindChapterEdges(renderer, { sections, enabled, report })
  let reported = 0
  let timer: number | undefined
  const cancel = () => window.clearTimeout(timer)
  const flush = () => {
    cancel()
    if (!renderer.scrolled || !renderer.viewSize || Math.abs(reported - renderer.start) < 1) return
    if (renderer.getContents()[0]?.doc.getSelection()?.type === 'Range') return
    void renderer.scrollToAnchor(renderer.start / renderer.viewSize).catch(report)
  }
  renderer.addEventListener(
    'relocate',
    () => {
      cancel()
      reported = renderer.start
    },
    { signal: listen.signal },
  )
  renderer.addEventListener(
    'scroll',
    () => {
      cancel()
      if (renderer.scrolled) timer = window.setTimeout(flush, 320)
    },
    { signal: listen.signal },
  )
  return () => {
    cancel()
    listen.abort()
    stopEdges()
  }
}
