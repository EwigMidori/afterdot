// @vitest-environment jsdom
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { getTarget } from './highlights'
import { bindSelection, clearSelection, type Lookup } from './index'
import { resolveTap } from './text'

const column = 10
const line = 24

// jsdom has no layout engine. Give each character a fixed cell and keep the
// browser's real Range, Selection and event propagation for everything else.
function page(text: string, language = 'en') {
  const paragraph = document.createElement('p')
  const node = document.createTextNode(text)
  paragraph.append(node)
  document.body.append(paragraph)
  const onLookup = vi.fn<(lookup: Lookup | null) => void>()
  const caret = (x: number) => {
    // Browsers can return the last caret even if the click landed in the right margin.
    const offset = Math.min(node.length, Math.max(0, Math.round(x / column)))
    const range = document.createRange()
    range.setStart(node, offset)
    range.collapse(true)
    return range
  }
  Object.defineProperty(document, 'caretRangeFromPoint', { configurable: true, value: caret })
  Object.defineProperty(document, 'caretPositionFromPoint', {
    configurable: true,
    value(x: number) {
      const range = caret(x)
      return { offsetNode: node, offset: range.startOffset }
    },
  })
  const dispose = bindSelection(document, { language, onLookup })
  const fire = (type: string, offset: number, detail = 1, pointerType = 'mouse') => {
    paragraph.dispatchEvent(
      new PointerEvent(type, {
        pointerType,
        isPrimary: true,
        pointerId: 1,
        button: 0,
        buttons: type.endsWith('down') || type === 'pointermove' ? 1 : 0,
        bubbles: true,
        cancelable: true,
        detail,
        clientX: column * offset + 2,
        clientY: line / 2,
      }),
    )
  }
  const click = (offset: number, detail = 1) => {
    for (const type of ['pointerdown', 'mousedown', 'pointerup', 'mouseup', 'click']) {
      fire(type, offset, detail)
    }
    if (detail === 2) fire('dblclick', offset, detail)
  }
  return { paragraph, node, click, fire, onLookup, dispose }
}

beforeEach(() => {
  vi.useFakeTimers()
  const rect = function (this: Range) {
    return new DOMRect(column * this.startOffset, 0, column * this.toString().length, line)
  }
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: rect })
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value(this: Range) {
      return [rect.call(this)]
    },
  })
})

afterEach(() => {
  vi.useRealTimers()
  document.getSelection()?.removeAllRanges()
  document.body.replaceChildren()
  Reflect.deleteProperty(document, 'caretRangeFromPoint')
  Reflect.deleteProperty(document, 'caretPositionFromPoint')
  Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect')
  Reflect.deleteProperty(Range.prototype, 'getClientRects')
})

test('single click looks up one word, blank space dismisses the result', ({ onTestFinished }) => {
  const { click, onLookup, dispose } = page('A book. We read.')
  onTestFinished(dispose)
  click(13)
  vi.advanceTimersByTime(60)
  expect(onLookup).not.toHaveBeenCalled()
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({
    kind: 'word',
    text: 'read',
    sentence: 'We read.',
    paragraph: 'A book. We read.',
  })
  click(80)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenLastCalledWith(null)
})

test('double click cancels the pending word lookup', ({ onTestFinished }) => {
  const { click, onLookup, dispose } = page('A book. We read.')
  onTestFinished(dispose)
  click(3)
  vi.advanceTimersByTime(90)
  click(3, 2)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({
    kind: 'sentence',
    text: 'A book.',
    sentence: 'A book.',
    paragraph: 'A book. We read.',
  })
})

test.for([0, 1, 2])(
  'touch double tap emits one sentence when WebKit sends %i clicks',
  (clicks, { onTestFinished }) => {
    const { fire, onLookup, dispose } = page('A book. We read.')
    onTestFinished(dispose)
    for (let tap = 1; tap <= 2; tap++) {
      fire('pointerdown', 3, tap, 'touch')
      vi.advanceTimersByTime(40)
      fire('pointerup', 3, tap, 'touch')
      if (tap <= clicks) fire('click', 3, tap, 'touch')
      vi.advanceTimersByTime(70)
    }
    vi.advanceTimersByTime(350)
    expect(onLookup).toHaveBeenCalledExactlyOnceWith({
      kind: 'sentence',
      text: 'A book.',
      sentence: 'A book.',
      paragraph: 'A book. We read.',
    })
  },
)

test('delayed iOS clicks and dblclick after both touches do not repeat the lookup', ({ onTestFinished }) => {
  const { fire, onLookup, dispose } = page('A book.')
  onTestFinished(dispose)
  for (const duration of [66, 50]) {
    fire('pointerdown', 3, 0, 'touch')
    vi.advanceTimersByTime(duration)
    fire('pointerup', 3, 0, 'touch')
  }
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({ kind: 'sentence', text: 'A book.', sentence: 'A book.' })
  vi.advanceTimersByTime(124)
  fire('click', 3)
  fire('dblclick', 3, 2)
  vi.advanceTimersByTime(29)
  fire('click', 3)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledTimes(1)
})

test('a canceled second touch preserves native selection instead of requesting a sentence', ({
  onTestFinished,
}) => {
  const { fire, node, onLookup, dispose } = page('A book.')
  onTestFinished(dispose)
  for (const type of ['pointerdown', 'pointerup', 'click', 'pointerdown', 'pointercancel'])
    fire(type, 3, 1, 'touch')
  document.getSelection()?.setBaseAndExtent(node, 2, node, 6)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({ kind: 'selection', text: 'book', sentence: 'A book.' })
})

test('two touches on a chapter link leave navigation to its click handler', ({ onTestFinished }) => {
  const { fire, paragraph, onLookup, dispose } = page('A book.')
  onTestFinished(dispose)
  const link = document.createElement('a')
  link.href = '#next'
  paragraph.replaceWith(link)
  link.append(paragraph)
  const navigate = vi.fn((event: MouseEvent) => event.preventDefault())
  link.addEventListener('click', navigate)
  for (const type of ['pointerdown', 'pointerup', 'pointerdown', 'pointerup', 'click'])
    fire(type, 3, 1, 'touch')
  vi.advanceTimersByTime(350)
  expect(navigate).toHaveBeenCalledOnce()
  expect(onLookup).not.toHaveBeenCalled()
})

test('点引号内的问号和双击说话人都能选中整句，保留下一个独立句', ({ onTestFinished }) => {
  const quote = '“Will it rain?” she asked.'
  const { click, onLookup, dispose } = page(`${quote} It did.`)
  onTestFinished(dispose)
  click(quote.indexOf('?'))
  click(quote.indexOf('asked'))
  click(quote.indexOf('asked'), 2)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledTimes(2)
  for (const [result] of onLookup.mock.calls) expect(result).toMatchObject({ kind: 'sentence', text: quote })
})

test('clicking sentence punctuation skips ruby annotations across nodes', ({ onTestFinished }) => {
  const { click, paragraph, onLookup, dispose } = page('に行こう。', 'ja')
  onTestFinished(dispose)
  const ruby = document.createElement('ruby')
  const rt = document.createElement('rt')
  rt.textContent = 'とうきょう'
  ruby.append('東京', rt)
  paragraph.prepend(ruby)
  click(4)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({
    kind: 'sentence',
    text: '東京に行こう。',
    sentence: '東京に行こう。',
  })
})

test('sentence ranges cross emphasis tags and stop at the sentence boundary', ({ onTestFinished }) => {
  const { paragraph, dispose } = page('Dr. James ')
  onTestFinished(dispose)
  const emphasis = document.createElement('em')
  emphasis.textContent = 'bought'
  paragraph.append(emphasis, ' books and books. Another day.')
  const hit = resolveTap(document, 'en', 53, 10, true)
  expect(hit?.lookup.text).toBe('Dr. James bought books and books.')
  expect(hit?.ranges.map((range) => range.toString())).toEqual(['Dr. James ', 'bought', ' books and books.'])
})

test('clearing the lookup before the tap timer expires keeps the pane closed', ({ onTestFinished }) => {
  const { click, onLookup, dispose } = page('No longer selected.')
  onTestFinished(dispose)
  click(5)
  clearSelection(document)
  vi.advanceTimersByTime(350)
  expect(onLookup).not.toHaveBeenCalled()
})

test('dragging with a native range looks up only the selected phrase', ({ onTestFinished }) => {
  const { fire, node, onLookup, dispose } = page('We read books.')
  onTestFinished(dispose)
  fire('pointerdown', 3)
  fire('pointermove', 13)
  const range = document.createRange()
  range.setStart(node, 3)
  range.setEnd(node, 13)
  document.getSelection()?.addRange(range)
  fire('pointerup', 13)
  fire('click', 13)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({
    kind: 'selection',
    text: 'read books',
    sentence: 'We read books.',
  })
})

test('touch handles work after pointer cancellation', ({ onTestFinished }) => {
  const { fire, node, onLookup, dispose } = page('We read books.')
  onTestFinished(dispose)
  fire('pointerdown', 4, 1, 'touch')
  fire('pointercancel', 4, 1, 'touch')
  const selection = document.getSelection()
  selection?.setBaseAndExtent(node, 3, node, 7)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({
    kind: 'selection',
    text: 'read',
    sentence: 'We read books.',
  })
  selection?.setBaseAndExtent(node, 3, node, 13)
  vi.advanceTimersByTime(350)
  expect(onLookup).toHaveBeenCalledTimes(2)
  expect(onLookup).toHaveBeenLastCalledWith({
    kind: 'selection',
    text: 'read books',
    sentence: 'We read books.',
  })
})

test('a swipe without selected text does not query a word', ({ onTestFinished }) => {
  const { fire, onLookup, dispose } = page('We read books.')
  onTestFinished(dispose)
  fire('pointerdown', 1)
  fire('pointermove', 10)
  fire('pointerup', 10)
  vi.advanceTimersByTime(350)
  expect(onLookup).not.toHaveBeenCalled()
})

test('leaving the chapter cancels pending lookups and detaches handlers', () => {
  const { click, onLookup, dispose } = page('We read books.')
  click(4)
  dispose()
  vi.advanceTimersByTime(350)
  click(2)
  vi.advanceTimersByTime(350)
  expect(onLookup).not.toHaveBeenCalled()
})

test('adjusting a touch selection defers its preview', ({ onTestFinished }) => {
  const { node, fire, onLookup, dispose } = page('We read more books.')
  onTestFinished(dispose)
  fire('pointerdown', 3, 1, 'touch')
  fire('pointercancel', 3, 1, 'touch')
  const selection = document.getSelection()
  for (const at of [7, 12, 18]) {
    selection?.setBaseAndExtent(node, 3, node, at)
    vi.advanceTimersByTime(170)
    expect(onLookup).not.toHaveBeenCalled()
  }
  vi.advanceTimersByTime(100)
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({
    kind: 'selection',
    text: 'read more books',
    sentence: 'We read more books.',
  })
  expect(selection?.toString()).toBe('read more books')
})

test('a tap on the inflection tail selects the Japanese verb across a ruby tag', ({ onTestFinished }) => {
  const { paragraph, dispose } = page('んだ。', 'ja')
  onTestFinished(dispose)
  const ruby = document.createElement('ruby')
  const reading = document.createElement('rt')
  reading.textContent = 'よ'
  ruby.append('読', reading)
  paragraph.prepend(ruby)
  const levels = new Map([['読んだ', { level: 1, lemma: '読む' }]])
  const result = resolveTap(document, 'ja', 12, 10, false, levels)
  expect(result?.lookup).toMatchObject({ kind: 'word', text: '読んだ' })
  expect(result?.ranges.map((r) => r.toString())).toEqual(['読', 'んだ'])
})

test('double taps and sentence punctuation keep just the whole sentence selected', ({ onTestFinished }) => {
  const { click, dispose } = page('We read books.')
  onTestFinished(dispose)
  click(3)
  expect(getTarget(document)?.lookup.kind).toBe('word')
  vi.advanceTimersByTime(45)
  click(3, 2)
  expect(getTarget(document)?.lookup.kind).toBe('sentence')
  expect(
    getTarget(document)
      ?.ranges.map((range) => range.toString())
      .join(''),
  ).toBe('We read books.')
  expect(document.getSelection()?.isCollapsed).toBe(true)
  click(13)
  expect(getTarget(document)?.lookup.kind).toBe('sentence')
  vi.advanceTimersByTime(400)
  expect(getTarget(document)?.lookup.kind).toBe('sentence')
  clearSelection(document)
  expect(getTarget(document)).toBeUndefined()
})

test('a touch outside a selection dismisses it on the first tap', ({ onTestFinished }) => {
  const { node, fire, onLookup, dispose } = page('We read more.')
  onTestFinished(dispose)
  document.getSelection()?.setBaseAndExtent(node, 3, node, 7)
  vi.advanceTimersByTime(300)
  expect(onLookup).toHaveBeenCalledTimes(1)
  fire('pointerdown', 30, 1, 'touch')
  fire('pointerup', 30, 1, 'touch')
  document.getSelection()?.removeAllRanges()
  fire('click', 30, 1, 'touch')
  vi.advanceTimersByTime(400)
  expect(onLookup).toHaveBeenCalledTimes(2)
  expect(onLookup).toHaveBeenLastCalledWith(null)
  expect(getTarget(document)).toBeUndefined()
})

test('beginning another long press cancels the first pending word lookup', ({ onTestFinished }) => {
  const { click, fire, node, onLookup, dispose } = page('We read more.')
  onTestFinished(dispose)
  click(1)
  vi.advanceTimersByTime(120)
  fire('pointerdown', 9, 1, 'touch')
  vi.advanceTimersByTime(500)
  expect(onLookup).not.toHaveBeenCalled()
  document.getSelection()?.setBaseAndExtent(node, 8, node, 12)
  fire('pointerup', 9, 1, 'touch')
  vi.advanceTimersByTime(300)
  expect(onLookup).toHaveBeenCalledExactlyOnceWith({
    text: 'more',
    sentence: 'We read more.',
    kind: 'selection',
  })
})
