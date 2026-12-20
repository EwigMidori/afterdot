import { type Fragment, intersections } from './chapter-text'
import type { ReadingWord } from './reading-words'
import type { Span } from './tokenize'

export interface InlineMarks {
  terms: StaticRangeInit[]
  readings: (StaticRangeInit & { kana: string; adjacent: boolean })[]
  native: Set<Element>
}

// Plain endpoints work even on WebViews without StaticRange / CSS Highlights.
function endpoints(spans: Fragment[], mark: Span) {
  const parts = Array.from(intersections(spans, [mark]))
  const first = parts[0]
  const last = parts.at(-1)
  if (first && last) return { ...first, endContainer: last.endContainer, endOffset: last.endOffset }
}

export function collectLabels(labels: InlineMarks, spans: Fragment[], words: ReadingWord[], terms: Span[]) {
  const reserved: Span[] = []
  for (const span of spans) {
    const parent = span.node.parentElement
    const ruby = parent?.closest('ruby')
    if (ruby) labels.native.add(ruby)
    if (ruby || parent?.closest('a,sup,sub,pre,code')) reserved.push(span)
  }
  for (const word of words) {
    // A single native base anywhere in the word protects the entire spelling.
    if (reserved.some((s) => s.start < word.end && s.end > word.start)) continue
    let previous = -1
    for (const part of word.parts) {
      const range = endpoints(spans, part)
      if (range) labels.readings.push({ ...range, kana: part.kana, adjacent: previous === part.start })
      previous = part.end
    }
  }
  for (const term of terms) {
    const range = endpoints(spans, term)
    if (range) labels.terms.push(range)
  }
}
