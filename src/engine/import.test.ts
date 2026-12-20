// @vitest-environment jsdom
import { Blob as NativeBlob, File as NativeFile } from 'node:buffer'
import { strToU8, zipSync } from 'fflate'
import { afterAll, beforeAll, expect, test, vi } from 'vitest'
import { inspectBook } from '../library/inspect'
import { prepareChapter, readEpub } from './epub'

// jsdom does not implement Blob.stream or Blob.arrayBuffer.
beforeAll(() => {
  vi.stubGlobal('Blob', NativeBlob)
  vi.stubGlobal('File', NativeFile)
})
afterAll(() => {
  vi.unstubAllGlobals()
})

const xml =
  '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>'
const opf = [
  '<package xmlns="http://www.idpf.org/2007/opf" xml:lang="en" version="3.0" unique-identifier="id">',
  '<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">local</dc:identifier>',
  '<dc:title xml:lang="ja">短編小説</dc:title><dc:creator>夏目漱石</dc:creator><dc:creator>林</dc:creator></metadata>',
  '<manifest><item href="blank.html" id="a" media-type="text/html"/>',
  '<item href="chapter.html" id="b" media-type="text/html"/></manifest>',
  '<spine><itemref idref="a"/><itemref idref="b"/></spine></package>',
].join('')

function sample(body = '<p>日本語</p>', extra: Record<string, string> = {}) {
  const files = {
    mimetype: 'application/epub+zip',
    'META-INF/container.xml': xml,
    'content.opf': opf,
    'blank.html': '<body><style>.a{}</style><p hidden>header</p><script>alert(1)</script></body>',
    'chapter.html': body,
    ...extra,
  }
  const data = zipSync(
    Object.fromEntries(Object.entries(files).map(([name, value]) => [name, strToU8(value)])),
  )
  return new File([new Uint8Array(data)], 'other-name.epub')
}

test('localized metadata comes from the book and a blank first chapter is omitted from navigation', async () => {
  expect(await inspectBook(sample())).toEqual({ title: '短編小説', author: '夏目漱石、林', chapters: 1 })
  const book = await readEpub(sample())
  expect(book.sections[0].linear).toBe('no')
  expect(book.toc).toEqual([{ href: 'chapter.html', label: '第 1 节' }])
  book.destroy()
})
test('rejects archive paths outside the book and refuses unreadable or unsupported files', async () => {
  await expect(inspectBook(sample(undefined, { '../book': 'x' }))).rejects.toThrow('目录异常')
  await expect(inspectBook(sample('<img src="missing.png">'))).rejects.toThrow('未包含可读章节')
  await expect(inspectBook(new File(['bogus'], 'x.epub'))).rejects.toThrow('无法读取 EPUB')
  await expect(inspectBook(new File(['bogus'], 'x.pdf'))).rejects.toThrow('EPUB、TXT、MOBI、AZW3')
  await expect(inspectBook(new File([], 'x.txt'))).rejects.toThrow('文件是空的')
  await expect(inspectBook(new File(['   '], 'x.txt'))).rejects.toThrow('文本为空')
})

test('a large head or hidden preface cannot hide readable later text, and render filtering reaches the end', async () => {
  const preface = `<div hidden>${'Ignore'.repeat(2_500)}</div>`
  const empty = `<body>${preface}</body>`
  await expect(inspectBook(sample(empty))).rejects.toThrow('未包含可读章节')
  const content = `<body>${preface}<p>Hello</p><script>bad()</script><img onerror="bad()"></body>`
  expect(await inspectBook(sample(content))).toMatchObject({ chapters: 1 })
  const full = prepareChapter(content)
  expect(full).toContain('<p>Hello</p>')
  expect(full).not.toContain('bad()')
})
