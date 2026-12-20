import type { Paginator } from 'foliate-js/paginator.js'
import type { SectionProgress } from 'foliate-js/progress.js'
import type { Navigation, Section } from './book'

export function pageState(
  sections: Section[],
  progress: SectionProgress,
  renderer: Pick<Paginator, 'start' | 'end' | 'viewSize' | 'pages' | 'scrolled'>,
) {
  const first = sections.findIndex((s) => s.linear !== 'no' && s.size > 0)
  const last = sections.findLastIndex((s) => s.linear !== 'no' && s.size > 0)
  function position(index: number, fraction: number, size: number | undefined) {
    const step = size && Number.isFinite(size) ? size : 0
    const start = renderer.scrolled ? renderer.start <= 1 : fraction < 0.000001
    const end = renderer.scrolled ? renderer.end >= renderer.viewSize - 2 : fraction + step >= 1 - 0.000001
    const atStart = start && index <= first
    const atEnd = end && index >= last
    // Foliate includes the visible page if passed a third argument. Use its leading
    // edge so that opening a book always starts at zero, even with a large font.
    const fractionInBook = progress.getProgress(index, fraction).fraction
    return { atStart, atEnd, progress: atStart ? 0 : atEnd ? 1 : Math.min(1, Math.max(0, fractionInBook)) }
  }
  function jump(value: number): Navigation {
    if (value <= 0) return { index: first, anchor: 0 }
    if (value >= 1) return { index: last, anchor: 1 }
    const [index, target] = progress.getSection(value)
    return {
      index,
      anchor: () => {
        if (renderer.scrolled) return target
        // A numeric anchor in Foliate is pageNumber / (pageCount - 1).
        // A "relocate" fraction is pageNumber / pageCount.
        const pages = renderer.pages
        if (typeof pages !== 'number' || pages <= 3) return target
        const count = pages - 2
        return Math.min(1, Math.floor((target + Number.EPSILON) * count) / (count - 1))
      },
    }
  }
  return { position, jump }
}
