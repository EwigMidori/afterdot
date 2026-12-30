import {
  beelineLayers,
  clearHighlightLayer,
  highlightRegistry,
  publishHighlight,
} from '../selection/highlights'
import { chapterText, type Fragment } from './lib/chapter-text'

export type BeelineBucket = 0 | 1 | 2 | 3

export interface ClipRect {
  left: number
  top: number
  width: number
  height: number
}

export interface LinePiece {
  node: Node
  start: number
  end: number
  top: number
  left: number
  right: number
}

export interface VisualLine {
  top: number
  left: number
  right: number
  column: number
  pieces: LinePiece[]
}

const lineTolerancePx = 2
const debounceMs = 150
const sliceBudgetMs = 4
const scrollBufferRatio = 0.75
const scrollSafeMarginRatio = 0.2
const blockSelector = 'p,li,pre,blockquote,dd,dt,td,h1,h2,h3,h4,h5,h6'
const stops = [0.22, 0.36, 0.64, 0.78] as const
const evenBuckets: readonly (BeelineBucket | null)[] = [0, 1, null, 3, 2]
const oddBuckets: readonly (BeelineBucket | null)[] = [2, 3, null, 1, 0]

export function bucketForPosition(lineIndex: number, progress: number): BeelineBucket | null {
  const palette = lineIndex % 2 === 0 ? evenBuckets : oddBuckets
  if (progress < stops[0]) return palette[0]
  if (progress < stops[1]) return palette[1]
  if (progress < stops[2]) return palette[2]
  if (progress < stops[3]) return palette[3]
  return palette[4]
}

export function overlapsClip(
  rect: { left: number; top: number; right: number; bottom: number },
  clip: ClipRect,
) {
  return (
    rect.left < clip.left + clip.width + lineTolerancePx &&
    rect.right > clip.left - lineTolerancePx &&
    rect.top < clip.top + clip.height + lineTolerancePx &&
    rect.bottom > clip.top - lineTolerancePx
  )
}

export function isViewportCovered(base: ClipRect, painted: ClipRect, marginRatio = scrollSafeMarginRatio) {
  if (base.width <= 0 || base.height <= 0) return false
  if (Math.abs(painted.width - base.width) > lineTolerancePx) return false
  const margin = Math.round(base.height * marginRatio)
  return (
    base.left >= painted.left - lineTolerancePx &&
    base.left + base.width <= painted.left + painted.width + lineTolerancePx &&
    base.top >= painted.top + margin &&
    base.top + base.height <= painted.top + painted.height - margin
  )
}

export function resolveLineParity(
  lines: readonly VisualLine[],
  lookupParity: (line: VisualLine) => 0 | 1 | undefined,
): (0 | 1)[] {
  let baseParity: 0 | 1 = 0
  for (let i = 0; i < lines.length; i++) {
    const cached = lookupParity(lines[i])
    if (cached !== undefined) {
      baseParity = ((cached - (i % 2) + 2) % 2) as 0 | 1
      break
    }
  }
  return lines.map((_, i) => ((baseParity + i) % 2) as 0 | 1)
}

function rawViewportClip(doc: Document): ClipRect {
  const view = doc.defaultView
  const frame = view?.frameElement
  const viewport = frame?.parentElement?.parentElement
  if (frame && viewport) {
    const source = frame.getBoundingClientRect()
    const bounds = viewport.getBoundingClientRect()
    if (bounds.width > 0 && bounds.height > 0) {
      return {
        left: bounds.left - source.left,
        top: bounds.top - source.top,
        width: bounds.width,
        height: bounds.height,
      }
    }
  }
  return { left: 0, top: 0, width: view?.innerWidth ?? 0, height: view?.innerHeight ?? 0 }
}

export function viewportClip(doc: Document, options?: { scrolled?: boolean }): ClipRect {
  const base = rawViewportClip(doc)
  if (!options?.scrolled || base.height <= 0) return base
  // Pre-color 0.75 viewport above and below in continuous scroll mode so incoming lines match immediately.
  const buffer = Math.round(base.height * scrollBufferRatio)
  return {
    left: base.left,
    top: base.top - buffer,
    width: base.width,
    height: base.height + buffer * 2,
  }
}

function snapBoundary(value: string, offset: number, min: number, max: number) {
  let clamped = Math.max(min, Math.min(max, Math.round(offset)))
  // Keep UTF-16 surrogate pairs intact when splitting text nodes.
  if (clamped > min && clamped < max && /[\uDC00-\uDFFF]/.test(value[clamped])) clamped--
  return clamped
}

function firstVisibleLineRect(rects: DOMRectList, clip: ClipRect) {
  let minLeft = Infinity
  let minTop = Infinity
  let maxRight = -Infinity
  let maxBottom = -Infinity
  let single = true
  let baseTop = 0
  let prevLeft = -Infinity
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i]
    if (r.width <= 0 && r.height <= 0) continue
    if (i === 0 || !Number.isFinite(minTop)) baseTop = r.top
    else if (Math.abs(r.top - baseTop) > lineTolerancePx || r.left < prevLeft - 1) single = false
    prevLeft = r.left
    if (r.left < minLeft) minLeft = r.left
    if (r.top < minTop) minTop = r.top
    if (r.right > maxRight) maxRight = r.right
    if (r.bottom > maxBottom) maxBottom = r.bottom
  }
  if (!Number.isFinite(minTop)) return null
  if (!overlapsClip({ left: minLeft, top: minTop, right: maxRight, bottom: maxBottom }, clip)) return null
  return { single, top: minTop, left: minLeft, right: maxRight }
}

function measurePiece(probe: Range, node: Node, start: number, end: number) {
  probe.setStart(node, start)
  probe.setEnd(node, end)
  return probe.getClientRects()
}

function isSingleLine(rects: DOMRectList, lineTop: number) {
  let prev = -Infinity
  for (let i = 0; i < rects.length; i++) {
    const r = rects[i]
    if (r.width <= 0 && r.height <= 0) continue
    if (Math.abs(r.top - lineTop) > lineTolerancePx || r.left < prev - 1) return false
    prev = r.left
  }
  return true
}

function splitFragmentIntoPieces(probe: Range, fragment: Fragment, clip: ClipRect): LinePiece[] {
  const node = fragment.node
  const value = node.nodeValue ?? ''
  const start = fragment.first
  const end = Math.min(value.length, fragment.first + (fragment.end - fragment.start))
  if (end <= start) return []
  const whole = measurePiece(probe, node, start, end)
  const bounds = firstVisibleLineRect(whole, clip)
  if (!bounds) return []
  if (bounds.single) return [{ node, start, end, top: bounds.top, left: bounds.left, right: bounds.right }]

  // Binary-search visual line breaks only for fragments that actually wrap.
  // Use previous line length to tighten the search window on narrow screens.
  const pieces: LinePiece[] = []
  let cursor = start
  let expectedLen = 0
  while (cursor < end) {
    const firstRect = measurePiece(probe, node, cursor, Math.min(end, cursor + 1))[0]
    if (!firstRect) break
    const lineTop = firstRect.top
    let lo = cursor + 1
    let hi = end
    let best = lo
    if (expectedLen > 0 && cursor + expectedLen < end) {
      const hintHi = Math.min(end, cursor + Math.ceil(expectedLen * 1.35))
      if (!isSingleLine(measurePiece(probe, node, cursor, hintHi), lineTop)) hi = hintHi - 1
      else {
        best = hintHi
        lo = hintHi + 1
      }
    }
    while (lo <= hi) {
      const mid = (lo + hi) >> 1
      if (isSingleLine(measurePiece(probe, node, cursor, mid), lineTop)) {
        best = mid
        lo = mid + 1
      } else {
        hi = mid - 1
      }
    }
    const pieceEnd = snapBoundary(value, best, cursor + 1, end)
    expectedLen = Math.max(expectedLen, pieceEnd - cursor)
    const sliceRects = measurePiece(probe, node, cursor, pieceEnd)
    const sliceBounds = firstVisibleLineRect(sliceRects, clip)
    if (sliceBounds) {
      pieces.push({
        node,
        start: cursor,
        end: pieceEnd,
        top: sliceBounds.top,
        left: sliceBounds.left,
        right: sliceBounds.right,
      })
    }
    cursor = pieceEnd
  }
  return pieces
}

export function clusterVisualLines(pieces: LinePiece[], columnWidth: number): VisualLine[] {
  const safeCol = columnWidth > 0 ? columnWidth : 1
  const lines: VisualLine[] = []
  for (const piece of pieces) {
    const column = Math.floor(piece.left / safeCol)
    const existing = lines.find(
      (line) => line.column === column && Math.abs(line.top - piece.top) <= lineTolerancePx,
    )
    if (existing) {
      existing.pieces.push(piece)
      if (piece.left < existing.left) existing.left = piece.left
      if (piece.right > existing.right) existing.right = piece.right
      continue
    }
    lines.push({ top: piece.top, left: piece.left, right: piece.right, column, pieces: [piece] })
  }
  lines.sort((a, b) => a.column - b.column || a.top - b.top)
  for (const line of lines) line.pieces.sort((a, b) => a.left - b.left)
  return lines
}

export function splitLineBuckets(
  line: VisualLine,
  lineIndex: number,
): Array<{ bucket: BeelineBucket; node: Node; startOffset: number; endOffset: number }> {
  const width = line.right - line.left
  if (width <= 1) return []
  const output: Array<{ bucket: BeelineBucket; node: Node; startOffset: number; endOffset: number }> = []
  const boundaries = [0, ...stops, 1]
  for (const piece of line.pieces) {
    const len = piece.end - piece.start
    const pieceWidth = piece.right - piece.left
    if (len <= 0 || pieceWidth <= 0) continue
    const value = piece.node.nodeValue ?? ''
    const startFrac = (piece.left - line.left) / width
    const endFrac = (piece.right - line.left) / width
    for (let i = 0; i < boundaries.length - 1; i++) {
      const segStart = Math.max(startFrac, boundaries[i])
      const segEnd = Math.min(endFrac, boundaries[i + 1])
      if (segEnd <= segStart) continue
      const bucket = bucketForPosition(lineIndex, (segStart + segEnd) / 2)
      if (bucket === null) continue
      const rawStart = piece.start + ((segStart - startFrac) / (endFrac - startFrac)) * len
      const rawEnd = piece.start + ((segEnd - startFrac) / (endFrac - startFrac)) * len
      const startOffset = snapBoundary(value, rawStart, piece.start, piece.end)
      const endOffset = snapBoundary(value, rawEnd, piece.start, piece.end)
      if (endOffset <= startOffset) continue
      output.push({ bucket, node: piece.node, startOffset, endOffset })
    }
  }
  return output
}

export function attachBeeLine(doc: Document, options?: { scrolled?: boolean }) {
  if (!doc.body) return
  const registry = highlightRegistry(doc)
  const view = doc.defaultView
  if (!registry || !view?.StaticRange) return

  let generation = 0
  let debounceTimer: number | undefined
  let sliceTimer: number | undefined
  let disposers: Array<() => void> = []
  let lineParity = new WeakMap<Node, Map<number, 0 | 1>>()
  let lastPaintedClip: ClipRect | null = null
  let lastSignature: string | null = null
  let nextNodeId = 1
  const nodeIds = new WeakMap<Node, number>()

  const getNodeId = (node: Node) => {
    let id = nodeIds.get(node)
    if (!id) {
      id = nextNodeId++
      nodeIds.set(node, id)
    }
    return id
  }

  const lookupParity = (line: VisualLine): 0 | 1 | undefined => {
    const anchor = line.pieces[0]
    if (!anchor) return undefined
    return lineParity.get(anchor.node)?.get(anchor.start)
  }

  const storeParity = (line: VisualLine, parity: 0 | 1) => {
    const anchor = line.pieces[0]
    if (!anchor) return
    let map = lineParity.get(anchor.node)
    if (!map) {
      map = new Map<number, 0 | 1>()
      lineParity.set(anchor.node, map)
    }
    map.set(anchor.start, parity)
  }

  const clearPublished = () => {
    for (const dispose of disposers) dispose()
    disposers = []
    lastSignature = null
  }

  const cancelPending = () => {
    generation++
    view.clearTimeout(debounceTimer)
    view.clearTimeout(sliceTimer)
  }

  const invalidate = () => {
    lineParity = new WeakMap<Node, Map<number, 0 | 1>>()
    lastPaintedClip = null
    lastSignature = null
  }

  const renderNow = (visible: Range, own: number, force = false) => {
    if (own !== generation || visible.startContainer.ownerDocument !== doc) return
    const clip = viewportClip(doc, options)
    const probe = doc.createRange()
    const segments = chapterText(doc, visible)
    const pieces: LinePiece[] = []
    let lastBlock: Element | null = null
    let lastBlockVisible = true

    const scan = () => {
      if (own !== generation) return
      const start = view.performance.now()
      do {
        const block = segments.next()
        if (block.done) {
          if (own !== generation) return
          const marks = beelineLayers.map(() => new view.Highlight())
          const counts = [0, 0, 0, 0]
          const bucketKeys: string[][] = [[], [], [], []]
          const lines = clusterVisualLines(pieces, clip.width)
          const parities = resolveLineParity(lines, lookupParity)
          for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
            const line = lines[lineIndex]
            const parity = parities[lineIndex]
            storeParity(line, parity)
            for (const item of splitLineBuckets(line, parity)) {
              marks[item.bucket].add(
                new view.StaticRange({
                  startContainer: item.node,
                  endContainer: item.node,
                  startOffset: item.startOffset,
                  endOffset: item.endOffset,
                }),
              )
              bucketKeys[item.bucket].push(`${getNodeId(item.node)}:${item.startOffset}-${item.endOffset}`)
              counts[item.bucket]++
            }
          }
          lastPaintedClip = clip
          const nextSignature = bucketKeys.map((items) => items.join(',')).join('|')
          if (!force && lastSignature === nextSignature) return
          lastSignature = nextSignature
          const nextDisposers: Array<() => void> = []
          for (let i = 0; i < beelineLayers.length; i++) {
            const layer = beelineLayers[i]
            if (counts[i] > 0) nextDisposers.push(publishHighlight(doc, layer, marks[i]))
            else clearHighlightLayer(doc, layer.name)
          }
          disposers = nextDisposers
          return
        }
        for (const fragment of block.value.spans) {
          const el = fragment.node.parentElement?.closest(blockSelector) ?? null
          if (el && el !== lastBlock) {
            lastBlock = el
            lastBlockVisible = overlapsClip(el.getBoundingClientRect(), clip)
          }
          if (el && !lastBlockVisible) continue
          for (const piece of splitFragmentIntoPieces(probe, fragment, clip)) pieces.push(piece)
        }
      } while (view.performance.now() - start < sliceBudgetMs)
      sliceTimer = view.setTimeout(scan, 8)
    }

    sliceTimer = view.setTimeout(scan, 0)
  }

  const show = (visible: Range, showOptions?: { immediate?: boolean; force?: boolean }) => {
    if (visible.startContainer.ownerDocument !== doc) return
    const force = Boolean(showOptions?.force)
    if (force) {
      invalidate()
    } else if (options?.scrolled && lastPaintedClip) {
      const base = rawViewportClip(doc)
      if (isViewportCovered(base, lastPaintedClip)) {
        cancelPending()
        return
      }
    }
    cancelPending()
    const own = generation
    if (showOptions?.immediate) {
      renderNow(visible, own, force)
      return
    }
    debounceTimer = view.setTimeout(() => renderNow(visible, own, force), debounceMs)
  }

  return {
    show,
    invalidate,
    pause: cancelPending,
    dispose() {
      cancelPending()
      clearPublished()
      invalidate()
    },
  }
}
