// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { beelineLayers } from '../selection/highlights'
import {
  attachBeeLine,
  bucketForPosition,
  clusterVisualLines,
  isViewportCovered,
  overlapsClip,
  resolveLineParity,
  splitLineBuckets,
  type VisualLine,
  viewportClip,
} from './beeline'
import { attachReadingTint } from './tint'

class FakeHighlight {
  priority = 0
  readonly ranges: StaticRangeInit[] = []
  add(range: StaticRangeInit) {
    this.ranges.push(range)
  }
}

class FakeStaticRange {
  readonly startContainer: Node
  readonly startOffset: number
  readonly endContainer: Node
  readonly endOffset: number
  constructor(init: StaticRangeInit) {
    this.startContainer = init.startContainer
    this.startOffset = init.startOffset
    this.endContainer = init.endContainer
    this.endOffset = init.endOffset
  }
}

function makeRect(left: number, top: number, right: number, bottom: number): DOMRect {
  return {
    x: left,
    y: top,
    left,
    top,
    right,
    bottom,
    width: right - left,
    height: bottom - top,
    toJSON: () => ({}),
  } as DOMRect
}

function installHighlights(view: Window) {
  const map = new Map<string, FakeHighlight>()
  Object.defineProperty(view, 'Highlight', { configurable: true, value: FakeHighlight })
  Object.defineProperty(view, 'StaticRange', { configurable: true, value: FakeStaticRange })
  Object.defineProperty(view, 'CSS', { configurable: true, value: { highlights: map } })
  return map
}

const originalGetClientRects = Object.getOwnPropertyDescriptor(Range.prototype, 'getClientRects')

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
  if (originalGetClientRects) Object.defineProperty(Range.prototype, 'getClientRects', originalGetClientRects)
  else Reflect.deleteProperty(Range.prototype, 'getClientRects')
  document.body.innerHTML = ''
  if (document.defaultView) {
    Reflect.deleteProperty(document.defaultView, 'Highlight')
    Reflect.deleteProperty(document.defaultView, 'StaticRange')
    Reflect.deleteProperty(document.defaultView, 'CSS')
  }
})

it('alternates anchor buckets across adjacent lines so wrap edges share color', () => {
  expect(bucketForPosition(0, 0.05)).toBe(0)
  expect(bucketForPosition(0, 0.28)).toBe(1)
  expect(bucketForPosition(0, 0.5)).toBeNull()
  expect(bucketForPosition(0, 0.7)).toBe(3)
  expect(bucketForPosition(0, 0.95)).toBe(2)

  // Odd line starts with the previous line's trailing anchor (2) and ends with (0).
  expect(bucketForPosition(1, 0.05)).toBe(2)
  expect(bucketForPosition(1, 0.28)).toBe(3)
  expect(bucketForPosition(1, 0.5)).toBeNull()
  expect(bucketForPosition(1, 0.7)).toBe(1)
  expect(bucketForPosition(1, 0.95)).toBe(0)
})

it('clusters cross-node inline pieces by line top tolerance and splits columns cleanly', () => {
  const a = document.createTextNode('Hello ')
  const b = document.createTextNode('world!')
  const c = document.createTextNode('Second line')
  const col2 = document.createTextNode('Next page')

  const lines = clusterVisualLines(
    [
      { node: b, start: 0, end: 6, top: 10.8, left: 60, right: 180 },
      { node: a, start: 0, end: 6, top: 10, left: 0, right: 60 },
      { node: c, start: 0, end: 11, top: 40, left: 0, right: 180 },
      { node: col2, start: 0, end: 9, top: 10, left: 420, right: 540 },
    ],
    400,
  )

  expect(lines).toHaveLength(3)
  expect(lines[0].pieces.map((p) => p.node)).toEqual([a, b])
  expect(lines[0].left).toBe(0)
  expect(lines[0].right).toBe(180)
  expect(lines[1].top).toBe(40)
  expect(lines[2].column).toBe(1)

  const buckets = splitLineBuckets(lines[0], 0)
  expect(buckets.some((item) => item.node === a && item.bucket === 0)).toBe(true)
  expect(buckets.some((item) => item.node === b && item.bucket === 2)).toBe(true)
})

it('clips rectangles outside the viewport cleanly', () => {
  const clip = { left: 0, top: 0, width: 320, height: 480 }
  expect(overlapsClip({ left: 10, top: 10, right: 200, bottom: 30 }, clip)).toBe(true)
  expect(overlapsClip({ left: 400, top: 10, right: 600, bottom: 30 }, clip)).toBe(false)
  expect(overlapsClip({ left: 10, top: 520, right: 200, bottom: 540 }, clip)).toBe(false)
})

it('skips ruby rt nodes, debounces updates, cancels stale runs, and clears all layers on dispose', () => {
  vi.useFakeTimers()
  const view = document.defaultView
  if (!view) throw new Error('missing view')
  const map = installHighlights(view)
  Object.defineProperty(view, 'innerWidth', { configurable: true, value: 400 })
  Object.defineProperty(view, 'innerHeight', { configurable: true, value: 400 })

  document.body.innerHTML = '<p>漢字<rt>かんじ</rt>と長い文章がここにあります。</p>'
  const rtText = document.querySelector('rt')?.firstChild
  const p = document.querySelector('p')
  if (!p) throw new Error('missing paragraph')

  const rectCalls = vi.fn(function (this: Range) {
    const text = this.startContainer.nodeValue ?? ''
    if (text === 'かんじ') return [makeRect(10, 0, 80, 14)] as unknown as DOMRectList
    const width = Math.max(10, (this.endOffset - this.startOffset) * 18)
    const left = this.startContainer === p.firstChild ? 10 : 80
    return [makeRect(left, 20, left + width, 40)] as unknown as DOMRectList
  })
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: rectCalls })
  vi.spyOn(p, 'getBoundingClientRect').mockReturnValue(makeRect(0, 0, 380, 60))

  const visible = document.createRange()
  visible.selectNodeContents(document.body)

  const controller = attachBeeLine(document)
  expect(controller).toBeDefined()

  // First debounced call should be cancelled when a second call arrives before 150ms.
  controller?.show(visible)
  vi.advanceTimersByTime(100)
  expect(map.size).toBe(0)
  controller?.show(visible)
  vi.advanceTimersByTime(140)
  expect(map.size).toBe(0)

  vi.advanceTimersByTime(20)
  expect(map.size).toBeGreaterThan(0)
  // Two single-line text fragments outside <rt> => exactly 2 getClientRects() calls total (O(1) per node).
  expect(rectCalls).toHaveBeenCalledTimes(2)
  for (const layer of beelineLayers) {
    const mark = map.get(layer.name)
    if (!mark) continue
    expect(mark.priority).toBe(-2)
    for (const range of mark.ranges) {
      expect(range.startContainer).not.toBe(rtText)
    }
  }

  // Pause cancels pending work without throwing.
  controller?.show(visible)
  controller?.pause()
  vi.advanceTimersByTime(200)

  controller?.dispose()
  for (const layer of beelineLayers) expect(map.has(layer.name)).toBe(false)
})

it('mutes beeline in pure mode and degrades gracefully without CSS.highlights', () => {
  document.body.innerHTML = '<p>Quiet line</p>'
  expect(attachReadingTint(document, { pure: true, profile: 'en', readingTint: 'beeline' })).toBeUndefined()
  expect(attachReadingTint(document, { pure: false, profile: 'ja', readingTint: 'beeline' })).toBeUndefined()
})

it('expands vertical clip buffer in scrolled mode so incoming lines are pre-colored', () => {
  vi.useFakeTimers()
  const view = document.defaultView
  if (!view) throw new Error('missing view')
  const map = installHighlights(view)
  Object.defineProperty(view, 'innerWidth', { configurable: true, value: 400 })
  Object.defineProperty(view, 'innerHeight', { configurable: true, value: 400 })

  const strict = viewportClip(document)
  const buffered = viewportClip(document, { scrolled: true })
  expect(strict).toEqual({ left: 0, top: 0, width: 400, height: 400 })
  expect(buffered).toEqual({ left: 0, top: -300, width: 400, height: 1000 })

  document.body.innerHTML = '<p>Incoming buffered line just below the viewport.</p>'
  const p = document.querySelector('p')
  if (!p) throw new Error('missing paragraph')
  // Placed at y=550..570: outside strict [0..400], inside scrolled buffer [-300..700].
  vi.spyOn(p, 'getBoundingClientRect').mockReturnValue(makeRect(0, 550, 360, 570))
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value: () => [makeRect(10, 550, 340, 570)] as unknown as DOMRectList,
  })
  const visible = document.createRange()
  visible.selectNodeContents(document.body)

  const strictController = attachBeeLine(document, { scrolled: false })
  strictController?.show(visible, { immediate: true })
  vi.advanceTimersByTime(20)
  expect(map.size).toBe(0)
  strictController?.dispose()

  const scrolledController = attachReadingTint(document, {
    pure: false,
    profile: 'en',
    readingTint: 'beeline',
    scrolled: true,
  })
  scrolledController?.show(visible, { immediate: true })
  vi.advanceTimersByTime(20)
  expect(map.size).toBeGreaterThan(0)
  scrolledController?.dispose()
})

it('preserves line parity across 1-line, 3-line, and upward scroll shifts', () => {
  const mkLine = (text: string, top: number) => ({
    top,
    left: 0,
    right: 300,
    column: 0,
    pieces: [{ node: document.createTextNode(text), start: 0, end: text.length, top, left: 0, right: 300 }],
  })
  const all = Array.from({ length: 10 }, (_, i) => mkLine(`Line ${i}`, i * 24))
  const cache = new WeakMap<Node, Map<number, 0 | 1>>()
  const lookup = (line: VisualLine) => cache.get(line.pieces[0].node)?.get(line.pieces[0].start)
  const store = (lines: typeof all, parities: (0 | 1)[]) => {
    lines.forEach((line, i) => {
      const a = line.pieces[0]
      let m = cache.get(a.node)
      if (!m) {
        m = new Map()
        cache.set(a.node, m)
      }
      m.set(a.start, parities[i])
    })
  }

  // Initial window: lines 0..5.
  const win0 = all.slice(0, 6)
  const p0 = resolveLineParity(win0, lookup)
  store(win0, p0)
  expect(p0).toEqual([0, 1, 0, 1, 0, 1])

  // Scroll down 1 line (odd shift): lines 1..6 -> lines 1..5 MUST keep original parity!
  const win1 = all.slice(1, 7)
  const p1 = resolveLineParity(win1, lookup)
  store(win1, p1)
  expect(p1).toEqual([1, 0, 1, 0, 1, 0])

  // Scroll down 3 more lines (odd shift): lines 4..9 -> retained lines 4..6 keep parity!
  const win2 = all.slice(4, 10)
  const p2 = resolveLineParity(win2, lookup)
  store(win2, p2)
  expect(p2).toEqual([0, 1, 0, 1, 0, 1])

  // Scroll back up to lines 3..8 -> line 3 gets parity 1 and retained lines 4..8 stay identical!
  const win3 = all.slice(3, 9)
  const p3 = resolveLineParity(win3, lookup)
  expect(p3).toEqual([1, 0, 1, 0, 1, 0])
})

it('skips recomputing inside scroll buffer, preserves bucket colors past margin, and resets on force resize', () => {
  vi.useFakeTimers()
  const view = document.defaultView
  if (!view) throw new Error('missing view')
  const map = installHighlights(view)
  Object.defineProperty(view, 'innerWidth', { configurable: true, value: 400 })
  Object.defineProperty(view, 'innerHeight', { configurable: true, value: 400 })

  // Mock frame + viewport so we can move scrollTop cleanly.
  let scrollOffset = 0
  const viewportEl = document.createElement('div')
  const frameEl = document.createElement('iframe')
  viewportEl.append(frameEl)
  vi.spyOn(viewportEl, 'getBoundingClientRect').mockImplementation(() => makeRect(0, 0, 400, 400))
  vi.spyOn(frameEl, 'getBoundingClientRect').mockImplementation(() =>
    makeRect(0, -scrollOffset, 400, 1600 - scrollOffset),
  )
  // Parent chain: frame -> wrapper -> viewport.
  const wrapper = document.createElement('div')
  wrapper.append(frameEl)
  viewportEl.append(wrapper)
  Object.defineProperty(view, 'frameElement', { configurable: true, value: frameEl })

  // Create 20 single-line paragraphs spaced 40px apart in iframe coordinates (y = 0..800).
  document.body.innerHTML = Array.from(
    { length: 20 },
    (_, i) => `<p>Paragraph line number ${i} text.</p>`,
  ).join('')
  const paras = [...document.querySelectorAll('p')]
  paras.forEach((p, i) => {
    vi.spyOn(p, 'getBoundingClientRect').mockImplementation(() => makeRect(10, i * 40, 380, i * 40 + 30))
  })
  const rectCalls = vi.fn(function (this: Range) {
    const p = this.startContainer.parentElement
    const idx = p ? paras.indexOf(p as HTMLParagraphElement) : 0
    return [makeRect(10, idx * 40, 380, idx * 40 + 30)] as unknown as DOMRectList
  })
  Object.defineProperty(Range.prototype, 'getClientRects', { configurable: true, value: rectCalls })

  const visible = document.createRange()
  visible.selectNodeContents(document.body)

  const controller = attachBeeLine(document, { scrolled: true })
  expect(controller).toBeDefined()
  controller?.show(visible, { immediate: true })
  vi.advanceTimersByTime(50)
  const initialCalls = rectCalls.mock.calls.length
  const initialMark0 = map.get(beelineLayers[0].name)
  expect(initialCalls).toBeGreaterThan(0)
  expect(initialMark0).toBeDefined()

  const bucketOfNode = (node: Node) => {
    for (let b = 0; b < beelineLayers.length; b++) {
      const ranges = map.get(beelineLayers[b].name)?.ranges ?? []
      if (ranges.some((r) => r.startContainer === node && r.startOffset === 0)) return b
    }
    return -1
  }
  const initialColors = new Map<Node, number>()
  for (const p of paras) {
    const text = p.firstChild
    if (text) initialColors.set(text, bucketOfNode(text))
  }

  // Small scroll (+40px = 1 line) stays inside 0.75x buffer (margin 0.2x = 80px) -> MUST skip completely!
  scrollOffset = 40
  expect(
    isViewportCovered(
      { left: 0, top: 40, width: 400, height: 400 },
      { left: 0, top: -300, width: 400, height: 1000 },
    ),
  ).toBe(true)
  controller?.show(visible)
  vi.advanceTimersByTime(250)
  expect(rectCalls.mock.calls.length).toBe(initialCalls)
  expect(map.get(beelineLayers[0].name)).toBe(initialMark0)

  // Scroll past safety margin (+260px -> bottom 660 > 620) -> recomputes, and retained lines MUST keep same bucket!
  scrollOffset = 260
  controller?.show(visible)
  vi.advanceTimersByTime(250)
  expect(rectCalls.mock.calls.length).toBeGreaterThan(initialCalls)
  for (let i = 6; i < 16; i++) {
    const text = paras[i].firstChild
    if (!text) continue
    const before = initialColors.get(text)
    if (before !== undefined && before >= 0) {
      expect(bucketOfNode(text)).toBe(before)
    }
  }

  // Force recompute (e.g. real resize reflow) clears cache and repaints.
  const beforeForceCalls = rectCalls.mock.calls.length
  controller?.show(visible, { immediate: true, force: true })
  vi.advanceTimersByTime(50)
  expect(rectCalls.mock.calls.length).toBeGreaterThan(beforeForceCalls)

  controller?.dispose()
})
