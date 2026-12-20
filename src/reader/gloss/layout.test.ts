// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import type { InlineMarks } from '../../language/lib/inline-marks'
import { layout } from './layout'

const viewport = { left: 0, top: 0, width: 320, height: 480 }
afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

function fixture() {
  const p = document.createElement('p')
  p.style.cssText = 'font-size:20px;line-height:32px;writing-mode:horizontal-tb'
  const text = document.createTextNode('学校')
  p.append(text)
  document.body.append(p)
  const mark = { startContainer: text, startOffset: 0, endContainer: text, endOffset: 1 }
  const marks: InlineMarks = {
    readings: [
      { ...mark, kana: 'がっ', adjacent: false },
      { ...mark, startOffset: 1, endOffset: 2, kana: 'こう', adjacent: true },
    ],
    native: new Set(),
    terms: [],
  }
  const rects = vi.fn((offset: number) => [new DOMRect(100 + 20 * offset, 100, 20, 20)])
  const create = document.createRange.bind(document)
  vi.spyOn(document, 'createRange').mockImplementation(() => {
    const range = create()
    Object.defineProperty(range, 'getClientRects', { value: () => rects(range.startOffset) })
    return range
  })
  return { marks, mark, p, rects }
}
it('原书 rt 优先，自动注音避让后才分配行间释义', () => {
  const { marks, mark, rects } = fixture()
  const page = layout(document, viewport, marks)
  expect(page.readings.map((item) => item.text)).toEqual(['がっこう'])
  rects.mockReturnValue([new DOMRect(100, 68, 20, 20)])
  expect(page.gloss(mark, viewport)).toBeUndefined()
  rects.mockReturnValue([new DOMRect(100, 34, 20, 20)])
  expect(page.gloss(mark, viewport)).toBeDefined()
  const ruby = document.createElement('ruby')
  const rt = document.createElement('rt')
  ruby.append(rt)
  marks.native.add(ruby)
  Object.defineProperty(rt, 'getClientRects', { value: () => [new DOMRect(100, 90, 20, 10)] })
  rects.mockImplementation((offset) => [new DOMRect(100 + 20 * offset, 100, 20, 20)])
  expect(layout(document, viewport, marks).readings).toHaveLength(0)
})

it('跨行保留可靠的分音，跳过无法切分的跨行词、过窄行距和竖排', () => {
  const { marks, rects, p } = fixture()
  const lines = [new DOMRect(100, 100, 20, 20), new DOMRect(0, 132, 20, 20)]
  rects.mockImplementation((offset) => [lines[offset]])
  const notes = () => layout(document, viewport, marks).readings
  expect(notes().map((item) => item.text)).toEqual(['がっ', 'こう'])
  rects.mockReturnValue(lines)
  expect(notes()).toHaveLength(0)
  rects.mockReturnValue([lines[0]])
  p.style.lineHeight = '24px'
  expect(notes()).toHaveLength(0)
  p.style.lineHeight = '32px'
  p.style.writingMode = 'vertical-rl'
  expect(notes()).toHaveLength(0)
})
