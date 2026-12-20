import type { Span } from './tokenize'

export interface Fragment {
  node: Node
  first: number
  start: number
  end: number
}

const excluded = 'rt, rp, script, style, noscript, svg, [hidden], [aria-hidden=true]'
const paragraph = 'p,li,pre,blockquote,dd,dt,td,div,body,h1,h2,h3,h4,h5,h6'
const chunkLength = 960

// Foliate already has a DOM range for the visible text. Walk from its first
// node, with context on both sides for phrases and near-edge scrolling.
function* nearbyText(doc: Document, visible?: Range) {
  const walker = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_CDATA_SECTION)
  if (!visible) {
    for (let node = walker.nextNode(); node; node = walker.nextNode())
      yield { node, offset: 0, value: node.nodeValue ?? '' }
    return
  }
  const { startContainer, endContainer, startOffset, endOffset } = visible
  if (!doc.body.contains(startContainer) || !doc.body.contains(endContainer)) return
  // The paginator reports element boundaries at offset zero (e.g. a heading).
  walker.currentNode = endContainer
  const end = endContainer.nodeValue === null ? walker.nextNode() : endContainer
  walker.currentNode = startContainer
  let offset = startContainer.nodeValue === null ? 0 : startOffset
  while (offset < chunkLength) {
    const previous = walker.previousNode()
    if (!previous) break
    offset += previous.nodeValue?.length ?? 0
  }
  offset = Math.max(0, offset - chunkLength)
  let remaining = Infinity
  for (let node: Node | null = walker.currentNode; node; node = walker.nextNode()) {
    const raw = node.nodeValue
    if (raw === null) continue
    if (node === end) remaining = endOffset + chunkLength
    const value = raw.slice(offset, remaining)
    if (value) yield { node, offset, value }
    remaining -= raw.length
    if (remaining <= 0) return
    offset = 0
  }
}

export function* chapterText(doc: Document, visible?: Range) {
  let current: Element | null = null
  let spans: Fragment[] = []
  let text = ''
  for (const { node, value, offset } of nearbyText(doc, visible)) {
    const parent = node.parentElement
    if (!value || !parent || parent.closest(excluded)) continue
    const block = parent.closest(paragraph)
    if (block !== current) {
      if (text.trim()) yield { spans, text }
      current = block
      spans = []
      text = ''
    }
    for (let first = 0; first < value.length; ) {
      let count = Math.min(chunkLength - text.length, value.length - first)
      if (count + first < value.length) {
        const tail = value.slice(first + count - Math.min(count, 128), first + count)
        const last = tail.match(/[\s.?!。！？」][^\s.?!。！？」]*$/u)
        if (last) count -= last[0].length - 1
        else if (count > 1 && /[\uD800-\uDBFF]/.test(value[first + count - 1])) count--
      }
      spans.push({ node, first: offset + first, start: text.length, end: text.length + count })
      text += value.slice(first, first + count)
      first += count
      if (text.length === chunkLength || first < value.length) {
        if (text.trim()) yield { spans, text }
        spans = []
        text = ''
      }
    }
  }
  if (text.trim()) yield { spans, text }
}

// Split ranges at inline nodes so ruby annotations are never underlined.
export function* intersections(spans: Fragment[], marks: Span[]) {
  let first = 0
  for (const mark of marks) {
    while (first < spans.length && spans[first].end <= mark.start) first++
    for (let i = first; i < spans.length && spans[i].start < mark.end; i++) {
      const fragment = spans[i]
      const base = fragment.first - fragment.start
      yield {
        startContainer: fragment.node,
        endContainer: fragment.node,
        startOffset: base + Math.max(fragment.start, mark.start),
        endOffset: base + Math.min(fragment.end, mark.end),
      }
    }
  }
}
