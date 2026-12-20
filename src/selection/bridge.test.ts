// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { paragraphContext } from './content'
import { getTarget, showTarget } from './highlights'
import { bindSelection, clearSelection, createSelectionBridge, freezeSelection } from './index'
import { resolveRange } from './text'

function chapter(...lines: string[]) {
  const doc = document.implementation.createHTMLDocument()
  const nodes = lines.map((line) => {
    const p = doc.createElement('p')
    const text = doc.createTextNode(line)
    p.append(text)
    doc.body.append(p)
    return text
  })
  function hit(part: number, start: number, end: number) {
    const range = doc.createRange()
    range.setStart(nodes[part], start)
    range.setEnd(nodes[part], end)
    const target = resolveRange(doc, 'en', range)
    if (!target) throw new Error('missing range')
    return target
  }
  return { doc, hit }
}

it('extends in both directions across pages of one document without duplicating the selected text', () => {
  const { doc, hit } = chapter('We read books,', 'and we tell stories.', 'We keep reading.')
  const bridge = createSelectionBridge()
  showTarget(doc, hit(0, 3, 7))
  expect(bridge.extend(doc, 'next')).toBe(true)
  expect(bridge.extend(doc, 'next')).toBe(true)
  expect(bridge.direction).toBe('next')
  const selection = bridge.resolve(doc, 'en', hit(2, 3, 7))
  expect(selection?.lookup).toMatchObject({
    kind: 'selection',
    text: 'read books,\nand we tell stories.\nWe keep',
  })
  expect(selection?.ranges.map((r) => r.toString())).toEqual([
    'read books,',
    'and we tell stories.',
    'We keep',
  ])
  expect(bridge.direction).toBeUndefined()
  if (!selection) throw new Error('missing selection')
  showTarget(doc, selection)
  expect(bridge.extend(doc, 'prev')).toBe(true)
  const reversed = bridge.resolve(doc, 'en', hit(0, 0, 2))
  expect(reversed?.lookup.text).toBe('We read books,\nand we tell stories.\nWe keep')
})

it('preserves text through two destroyed iframes, supports endpoint changes, and never repeats a chapter', () => {
  const a = chapter('An apple and')
  const b = chapter('a pear', 'and')
  const c = chapter('a peach and one more.')
  const bridge = createSelectionBridge()
  const attach = (doc: Document) => bindSelection(doc, { bridge, language: 'en', onLookup: () => {} })
  const leaveA = attach(a.doc)
  showTarget(a.doc, a.hit(0, 3, 8))
  expect(bridge.extend(a.doc, 'next')).toBe(true)
  a.doc.body.replaceChildren()
  leaveA()
  const leaveB = attach(b.doc)
  expect(bridge.extend(b.doc, 'prev')).toBe(false)
  expect(bridge.extend(b.doc, 'next')).toBe(true)
  b.doc.body.replaceChildren()
  leaveB()
  const leaveC = attach(c.doc)
  const result = bridge.resolve(c.doc, 'en', c.hit(0, 2, 7))
  expect(result?.lookup.text).toBe('apple and\na pear\nand\na peach')
  expect(result?.ranges.map((r) => r.toString())).toEqual(['a peach'])
  const adjusted = bridge.resolve(c.doc, 'en', c.hit(0, 2, 15))
  expect(adjusted?.lookup.text).toBe('apple and\na pear\nand\na peach and one')
  clearSelection(c.doc)
  expect(bridge.direction).toBeUndefined()
  expect(bridge.resolve(c.doc, 'en', c.hit(0, 12, 15))?.lookup.text).toBe('one')
  leaveC()
})

it('extends backwards across a chapter boundary while retaining natural reading order', () => {
  const bridge = createSelectionBridge()
  const last = chapter('Now home again.')
  const first = chapter('Time to go.')
  showTarget(last.doc, last.hit(0, 4, 8))
  bridge.extend(last.doc, 'prev')
  bridge.detach(last.doc)
  const selected = bridge.resolve(first.doc, 'en', first.hit(0, 5, 7))
  expect(selected?.lookup.text).toBe('to go.\nNow home')
  expect(selected?.ranges.map((r) => r.toString())).toEqual(['to go.'])
})

it('ignores nested pronunciation and hidden text, retaining exact line breaks and ranges', () => {
  const { doc } = chapter()
  const p = doc.createElement('p')
  const ruby = doc.createElement('ruby')
  const rt = doc.createElement('rt')
  rt.textContent = 'と'
  ruby.append('図', rt)
  const emphasis = doc.createElement('strong')
  emphasis.textContent = '書館'
  const hidden = doc.createElement('span')
  hidden.hidden = true
  hidden.textContent = 'hidden'
  p.append('   ', ruby, emphasis, hidden, doc.createElement('br'), 'で読む。   ')
  doc.body.append(p)
  const range = doc.createRange()
  range.selectNodeContents(p)
  const result = resolveRange(doc, 'ja', range)
  expect(result?.lookup.text).toBe('図書館\nで読む。')
  expect(result?.ranges.map((r) => r.toString())).toEqual(['図', '書館', 'で読む。   '])
  range.selectNodeContents(rt)
  expect(resolveRange(doc, 'ja', range)).toBeNull()
})

it('retains app highlights after the system handles are dismissed', () => {
  const p = document.createElement('p')
  p.textContent = 'Plain text'
  document.body.append(p)
  const range = document.createRange()
  range.selectNodeContents(p)
  document.getSelection()?.addRange(range)
  const target = resolveRange(document, 'en', range)
  if (!target) throw new Error('missing target')
  showTarget(document, target)
  freezeSelection(document)
  expect(document.getSelection()?.isCollapsed).toBe(true)
  expect(getTarget(document)).toBe(target)
  clearSelection(document)
  expect(getTarget(document)).toBeUndefined()
  p.remove()
})

it('caps paragraph context without cutting surrogate pairs or truncating the sentence', () => {
  const source = `${'𠀀'.repeat(1400)}We read.${'𠀀'.repeat(1301)}`
  const found = paragraphContext(source, { start: 2800, end: 2808 })
  expect(found).toContain('We read.')
  expect(found?.length).toBeLessThanOrEqual(2200)
  expect(found).not.toMatch(/^[\uDC00-\uDFFF]|[\uD800-\uDBFF]$/u)
})

it('supports whole-element selection and partial text endpoints without including adjacent siblings', () => {
  const { doc } = chapter()
  const left = doc.createTextNode('a first ')
  const middle = doc.createElement('strong')
  middle.textContent = 'middle'
  const right = doc.createTextNode(' and last')
  const row = doc.createElement('p')
  row.append(left, middle, right)
  doc.body.append(row)
  const range = doc.createRange()
  range.selectNodeContents(row)
  expect(resolveRange(doc, 'en', range)?.lookup.text).toBe('a first middle and last')
  range.setStart(row, 1)
  range.setEnd(row, 2)
  expect(resolveRange(doc, 'en', range)?.lookup.text).toBe('middle')
  range.setStart(left, 2)
  expect(resolveRange(doc, 'en', range)?.lookup.text).toBe('first middle')
  range.setEnd(right, 4)
  expect(resolveRange(doc, 'en', range)?.lookup.text).toBe('first middle and')
  range.setStart(row, 1)
  expect(resolveRange(doc, 'en', range)?.lookup.text).toBe('middle and')
})

it('joins a very long paragraph across a page break within a single live text node', () => {
  const prefix = 'We '.repeat(5000)
  const sentence = 'read this sentence from the beginning to the end.'
  const { doc, hit } = chapter(prefix + sentence)
  const bridge = createSelectionBridge()
  showTarget(doc, hit(0, prefix.length, prefix.length + 4))
  expect(bridge.extend(doc, 'next')).toBe(true)
  const last = prefix.length + sentence.length
  const result = bridge.resolve(doc, 'en', hit(0, last - 4, last))
  expect(result?.lookup.text).toBe(sentence)
  expect(result?.ranges.map((r) => r.toString())).toEqual([sentence])
  expect(result?.range.toString()).toBe(sentence)
})
