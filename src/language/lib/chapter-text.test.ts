// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import { chapterText, intersections } from './chapter-text'

afterEach(() => document.body.replaceChildren())

it('直接从可见处向两侧取上下文，跳过远处段落，保留行内标签和注音偏移', () => {
  const paragraph = document.createElement('p')
  const tag = document.createElement('em')
  tag.textContent = 'turn'
  const ruby = document.createElement('ruby')
  const note = document.createElement('rt')
  note.textContent = 'うみ'
  ruby.append('海', note)
  paragraph.append(tag, ' over ', ruby)
  document.body.append(`before${' '.repeat(1500)}`, paragraph, `${' '.repeat(1500)}after`)
  const visible = document.createRange()
  visible.setStart(tag, 0)
  visible.setEnd(ruby, 0)
  const blocks = Array.from(chapterText(document, visible))
  expect(blocks.map((block) => block.text)).toEqual(['turn over 海'])
  const parts = Array.from(intersections(blocks[0].spans, [{ start: 0, end: 9 }]))
  expect(parts.map((p) => p.startContainer.nodeValue?.slice(p.startOffset, p.endOffset))).toEqual([
    'turn',
    ' over',
  ])
})

it('超长单节点的中间可见时，提示仍指向原节点的准确字符', () => {
  const node = document.createTextNode(`${'a '.repeat(30000)}journey ${'c '.repeat(30000)}`)
  document.body.append(node)
  const visible = document.createRange()
  visible.setStart(node, 60000)
  visible.setEnd(node, 60007)
  const blocks = Array.from(chapterText(document, visible))
  expect(blocks.map(({ text }) => text).join('').length).toBeLessThan(2000)
  const block = blocks.find(({ text }) => text.includes('journey'))
  if (!block) throw new Error('缺少可见词')
  const start = block.text.indexOf('journey')
  const [hit] = intersections(block.spans, [{ start, end: start + 7 }])
  expect(hit.startContainer).toBe(node)
  expect(hit.startOffset).toBe(60000)
  expect(hit.endOffset).toBe(60007)
})

it('章节切换后拒绝使用上一章的范围', () => {
  const other = document.implementation.createHTMLDocument()
  document.body.textContent = 'Next chapter'
  const visible = other.createRange()
  visible.selectNodeContents(other.body)
  expect(Array.from(chapterText(document, visible))).toEqual([])
})
it('识别跨行内标签的表达，排除注音和隐藏文字，保留正文内容和顺序', () => {
  const p = document.createElement('p')
  const ruby = document.createElement('ruby')
  const rt = document.createElement('rt')
  const hidden = document.createElement('span')
  hidden.hidden = true
  hidden.textContent = 'other'
  rt.textContent = 'よ'
  ruby.append('読', rt)
  p.append('本を', ruby, hidden, 'んだ。')
  document.body.append(p)
  const before = document.body.outerHTML
  const [block] = Array.from(chapterText(document))
  expect(block.text).toBe('本を読んだ。')
  const pieces = Array.from(intersections(block.spans, [{ start: 2, end: 5 }]))
  expect(
    pieces.map((part) => part.startContainer.nodeValue?.slice(part.startOffset, part.endOffset)),
  ).toEqual(['読', 'んだ'])
  expect(document.body.outerHTML).toBe(before)
})
it('超长段落按块扫描，每个片段的偏移可映射回原始文本', () => {
  const source = 'Long text. '.repeat(2000)
  document.body.textContent = source
  const blocks = Array.from(chapterText(document))
  expect(blocks.map((b) => b.text).join('')).toEqual(source)
  expect(blocks.every((block) => block.text.length <= 960)).toBe(true)
  for (const block of blocks) {
    const [part] = Array.from(intersections(block.spans, [{ start: 0, end: 4 }]))
    expect(part.startContainer.nodeValue?.slice(part.startOffset, part.endOffset)).toEqual(
      block.text.slice(0, 4),
    )
  }
})
