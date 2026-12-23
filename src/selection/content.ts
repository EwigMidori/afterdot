import { isChapterElement } from '../engine/chapterTarget'

interface Fragment {
  node: Node
  start: number
  end: number
  offset: number
}

export interface Span {
  start: number
  end: number
}

const excluded = 'rt, rp, script, style, noscript, [hidden], [aria-hidden=true], a[data-afterdot-note]'
const ignoredContext = `${excluded}, nav, header, footer, aside, svg`
const block = 'p,h1,h2,h3,h4,h5,h6,li,pre,blockquote,dd,dt,td,div,figcaption,section,article,body'
const leafBlock = 'p,h1,h2,h3,h4,h5,h6,li,pre,blockquote,dd,dt,td,div,figcaption'
const CONTEXT_LIMIT = 2200
const BEFORE_TARGET = 280
const AFTER_TARGET = 120

export function paragraphOf(node: Node) {
  return (isChapterElement(node) ? node : node.parentElement)?.closest(block) ?? null
}

function isText(node: Node) {
  return node.nodeType === Node.TEXT_NODE || node.nodeType === Node.CDATA_SECTION_NODE
}

// A selection endpoint is normally a text node. Walk directly between these
// nodes: intersectsNode() on thousands of siblings repeatedly counts preceding
// children. Preserve exact element-offset semantics for e.g. select-all ranges.
function clippedTree(doc: Document, root: Node, clip?: Range) {
  const mask = NodeFilter.SHOW_TEXT | NodeFilter.SHOW_CDATA_SECTION | NodeFilter.SHOW_ELEMENT
  const walker = doc.createTreeWalker(root, mask)
  if (!clip) return { walker, first: root }
  const { startContainer, endContainer } = clip
  const first = isText(startContainer) ? startContainer : root
  const last = isText(endContainer) ? endContainer : undefined
  const checkStart = !isText(startContainer) && (startContainer !== root || clip.startOffset !== 0)
  const checkEnd = !last && (endContainer !== root || clip.endOffset !== root.childNodes.length)
  walker.currentNode = first
  return { walker, first, last, check: checkStart || checkEnd ? clip : undefined }
}

// Read the live nodes to keep the UTF-16 offsets usable by CSS.highlights. Text
// copied from cloneContents() loses ancestor information for ruby-only selections.
export function indexText(doc: Document, root: Node, clip?: Range) {
  const { walker, first, last, check } = clippedTree(doc, root, clip)
  const fragments: Fragment[] = []
  let text = ''
  let lastBlock: Element | null = null
  let lineBreak = false
  for (let node: Node | null = first; node; node = node === last ? null : walker.nextNode()) {
    if (check && !check.intersectsNode(node)) continue
    if (node.nodeName === 'BR' || node.nodeName === 'br') {
      lineBreak = true
      continue
    }
    if (!node.nodeValue || node.parentElement?.closest(excluded)) continue
    const offset = node === clip?.startContainer ? clip.startOffset : 0
    const end = node === clip?.endContainer ? clip.endOffset : node.nodeValue.length
    const value = node.nodeValue.slice(offset, end)
    if (!value) continue
    const parent = node.parentElement?.closest(block) ?? null
    if (!value.trim() && parent !== lastBlock) continue
    if (text && (lineBreak || parent !== lastBlock) && !text.endsWith('\n')) text += '\n'
    lastBlock = parent
    lineBreak = false
    const start = text.length
    text += value
    fragments.push({ node, start, offset, end: text.length })
  }

  const ranges = ({ start, end }: Span) => {
    const matches: Range[] = []
    for (const part of fragments) {
      if (part.start >= end) break
      if (part.end <= start) continue
      const range = doc.createRange()
      range.setStart(part.node, part.offset + Math.max(0, start - part.start))
      range.setEnd(part.node, part.offset + Math.min(end, part.end) - part.start)
      matches.push(range)
    }
    return matches
  }
  return { text, fragments, ranges }
}

export function selectedText(range: Range, doc: Document) {
  return indexText(doc, range.commonAncestorContainer, range)
}

// The v1 archive allows up to 2,200 Unicode scalar values. Stay inside this bound
// even when the paragraph contains surrogate pairs and a very long sentence.
export function paragraphContext(source: string, sentence: Span) {
  const limit = CONTEXT_LIMIT
  if (source.length <= limit) return source.trim()
  if (sentence.end - sentence.start > limit) return undefined
  const room = limit - (sentence.end - sentence.start)
  const preferredBefore = Math.floor(room * 0.7)
  const from = Math.max(0, Math.min(sentence.start - preferredBefore, source.length - limit))
  const to = from + limit
  const start = from + Number(/[\uDC00-\uDFFF]/u.test(source.charAt(from)))
  const end = to - Number(/[\uD800-\uDBFF]/u.test(source.charAt(to - 1)))
  return source.slice(start, end).trim()
}

function isStandaloneParagraphBlock(el: Element, root: Element, accepted: Element[]) {
  if (el === root || el.contains(root) || root.contains(el)) return false
  if (!el.matches(leafBlock) || el.closest(ignoredContext)) return false
  if (el.querySelector(leafBlock) !== null) return false
  return !accepted.some((other) => other.contains(el) || el.contains(other))
}

// Walk neighboring prose blocks backward (~280 chars) and forward (~120 chars),
// keeping whole natural paragraphs intact whenever they fit within 2,200 chars.
export function surroundingParagraphContext(doc: Document, root: Element, rootText: string, sentence: Span) {
  const container = doc.body ?? doc.documentElement
  const current = rootText.trim()
  if (!current) return undefined
  const currentChars = Array.from(current).length
  if (!container || root === container || currentChars > CONTEXT_LIMIT) {
    return paragraphContext(rootText, sentence)
  }

  let beforeChars = Array.from(rootText.slice(0, sentence.start)).length
  let afterChars = Array.from(rootText.slice(sentence.end)).length
  let totalChars = currentChars

  const prevEls: Element[] = []
  const prevChunks: string[] = []
  const backward = doc.createTreeWalker(container, NodeFilter.SHOW_ELEMENT)
  backward.currentNode = root
  while (beforeChars < BEFORE_TARGET) {
    const node = backward.previousNode()
    if (!node) break
    const el = node as Element
    if (!isStandaloneParagraphBlock(el, root, prevEls)) continue
    const chunk = indexText(doc, el).text.trim()
    if (!chunk) continue
    const chunkChars = Array.from(chunk).length
    if (totalChars + 2 + chunkChars > CONTEXT_LIMIT) break
    prevEls.push(el)
    prevChunks.unshift(chunk)
    totalChars += 2 + chunkChars
    beforeChars += 2 + chunkChars
  }

  const nextEls: Element[] = []
  const nextChunks: string[] = []
  const forward = doc.createTreeWalker(container, NodeFilter.SHOW_ELEMENT)
  forward.currentNode = root
  while (afterChars < AFTER_TARGET) {
    const node = forward.nextNode()
    if (!node) break
    const el = node as Element
    if (!isStandaloneParagraphBlock(el, root, nextEls)) continue
    const chunk = indexText(doc, el).text.trim()
    if (!chunk) continue
    const chunkChars = Array.from(chunk).length
    if (totalChars + 2 + chunkChars > CONTEXT_LIMIT) break
    nextEls.push(el)
    nextChunks.push(chunk)
    totalChars += 2 + chunkChars
    afterChars += 2 + chunkChars
  }

  return [...prevChunks, current, ...nextChunks].join('\n\n')
}
