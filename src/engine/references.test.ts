// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import { bindSelection } from '../selection'
import { indexText } from '../selection/content'
import { prepareChapter } from './epub'
import { type BookReference, references } from './references'

function chapter(body: string, other = '') {
  const doc = new DOMParser().parseFromString(prepareChapter(body), 'text/html')
  const load = vi.fn(async () => other)
  const image = vi.fn(() => null)
  const show = vi.fn<(ref: BookReference) => void>()
  const follow = vi.fn<(href: string) => void>()
  const detach = references(load, image)(doc, 'text/part.xhtml', show, follow)
  const activate = (selector: string) => {
    doc.querySelector(selector)?.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))
    const ref = show.mock.lastCall?.[0]
    if (!ref) throw new Error('Reference was not activated')
    return ref
  }
  return { doc, show, activate, detach, load, image, follow }
}

test('EPUB3 notes open by keyboard, preserve multiple paragraphs and exclude backlinks', async () => {
  const { doc, show, detach, load } = chapter(`
    <a epub:type="noteref" href="#term">※</a>
    <aside epub:type="footnote" id="term" hidden><p>A <em>definition</em>.</p><p>Second part.</p>
    <a epub:type="backlink" href="#ref">Back</a></aside>`)
  const link = doc.querySelector('a')
  expect(link?.getAttribute('role')).toBe('button')
  expect(link?.hasAttribute('href')).toBe(false)
  const key = () => new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key: 'Enter' })
  expect(link?.dispatchEvent(key())).toBe(false)
  const ref = show.mock.lastCall?.[0]
  expect(ref?.kind).toBe('note')
  await expect(ref?.read()).resolves.toBe('A definition.\nSecond part.')
  expect(load).not.toHaveBeenCalled()
  detach()
  expect(link?.dispatchEvent(key())).toBe(true)
  expect(show).toHaveBeenCalledOnce()
})

test('cross-chapter notes load on demand and stop after the verse and last continuation', async () => {
  const { activate, load } = chapter(
    '<a href="../end%20notes.xhtml#fn1"><sup>[1]</sup></a>',
    `<p class="footnote"><a id="fn1"></a> [1] Intro.</p>
     <p class="poem">One<br/>Two</p>
     <p class="footnote">Continued.</p>
     <p class="footnote"><a id="fn2"></a> [2] Next.</p>`,
  )
  const item = activate('sup')
  expect(load).not.toHaveBeenCalled()
  await expect(item.read()).resolves.toBe('Intro.\n\nOne\nTwo\n\nContinued.')
  expect(load).toHaveBeenCalledWith('end notes.xhtml')
})

test('external links and forged marker attributes stay inert, missing local fragments reject', async () => {
  const { doc, activate, load } = chapter(`
   <a href="//example.org/#fn1"><sup>A</sup></a>
   <a href="https://example.org/img.jpg" title="linked image">B</a>
   <a data-afterdot-note="#fn2" data-afterdot-plate="plate.jpg" data-afterdot-link="part.xhtml">C</a>
   <a href="toc.xhtml#section">Contents</a>
   <a id="missing" role="doc-noteref" href="#booknote">D</a>`)
  expect(doc.querySelectorAll('a[role=button]')).toHaveLength(1)
  expect(doc.querySelectorAll('a[data-afterdot-link]')).toHaveLength(1)
  expect(doc.querySelectorAll('a[href]')).toHaveLength(0)
  await expect(activate('#missing').read()).rejects.toThrow('缺少脚注内容')
  expect(load).not.toHaveBeenCalled()
})

test('书内链接支持嵌套文字和键盘激活，拖动与选区调整保留原文', () => {
  const { doc, follow, show, detach } = chapter(`
    <a href="../text/part.xhtml#chapter:2"><em>Continue</em></a>
    <a href="#return" epub:type="backlink"><sup>Back</sup></a>
    <a href="https://outside.example/#chapter:2">Web</a>
    <a href="//outside.example">Outside</a>`)
  const [first, second] = doc.querySelectorAll('a[role=link]')
  expect(doc.querySelectorAll('a[role=link]')).toHaveLength(2)
  expect(doc.querySelectorAll('a[href]')).toHaveLength(0)
  const tap = () => first.querySelector('em')?.dispatchEvent(new MouseEvent('click', { bubbles: true }))
  tap()
  expect(follow).toHaveBeenLastCalledWith('../text/part.xhtml#chapter:2')
  second.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, key: 'Enter' }))
  expect(follow).toHaveBeenLastCalledWith('#return')
  const pointer = (name: string, x: number) => {
    const event = new MouseEvent(name, { bubbles: true, clientX: x })
    Object.defineProperty(event, 'isPrimary', { value: true })
    first.dispatchEvent(event)
  }
  pointer('pointerdown', 15)
  pointer('pointermove', 35)
  pointer('pointerup', 15)
  tap()
  pointer('pointerdown', 15)
  pointer('pointercancel', 15)
  tap()
  detach()
  tap()
  expect(follow).toHaveBeenCalledTimes(2)
  expect(show).not.toHaveBeenCalled()
})

test('a linked image wrapper can reference only a local picture', async () => {
  const { activate, load, image } = chapter(
    '<a title="linked image" href="plates/view.xhtml">Caption</a>',
    '<img src="https://outside.example/image.jpg">',
  )
  const item = activate('a')
  expect(item.kind).toBe('plate')
  await expect(item.read()).rejects.toThrow('书外链接')
  expect(load).toHaveBeenCalledWith('text/plates/view.xhtml')
  expect(image).not.toHaveBeenCalled()
})

test('Kindle 仅允许书内位置或页内锚点，脚注编号与一般目录链接分别处理', () => {
  const html = prepareChapter(
    `
    <a href="filepos:00001230">Contents</a>
    <a href="kindle:pos:fid:0006:off:000000001K">Second chapter</a>
    <a href="#local">Here</a>
    <a href="filepos:123">[2]</a>
    <a href="kindle:embed:0022">Resource</a>
    <a href="https://example.org">Web</a>
    <a href="filepos:3x">Invalid</a>`,
    true,
  )
  const doc = new DOMParser().parseFromString(html, 'text/html')
  expect(
    Array.from(doc.querySelectorAll('a[role=link]'), (link) => link.getAttribute('data-afterdot-link')),
  ).toEqual(['filepos:00001230', 'kindle:pos:fid:0006:off:000000001K', '#local'])
  expect(doc.querySelector('a[data-afterdot-note]')?.textContent).toBe('[2]')
  expect(doc.querySelector('a[href]')).toBeNull()
})

test('WebView non-cancelable superscript taps open the note without looking up its number', () => {
  const { doc, detach, show } = chapter(
    '<p>Argument.<a href="#fn40"><sup>[40]</sup></a></p><aside id="fn40">The argument.</aside>',
  )
  const paragraph = doc.querySelector('p')
  const marker = doc.querySelector('sup')
  if (!paragraph || !marker) throw new Error('Missing marker')
  const onLookup = vi.fn()
  const stop = bindSelection(doc, { language: 'en', onLookup })
  try {
    const tap = new MouseEvent('click', { bubbles: true, cancelable: false })
    // Like a WebView wrapper, this event target has DOM methods but belongs
    // to neither window's Element prototype.
    Object.defineProperty(tap, 'target', { value: { closest: marker.closest.bind(marker) } })
    marker.dispatchEvent(tap)
    expect(show).toHaveBeenCalledOnce()
    expect(onLookup).not.toHaveBeenCalled()
    expect(indexText(doc, paragraph).text).toBe('Argument.')
  } finally {
    stop()
    detach()
  }
})
