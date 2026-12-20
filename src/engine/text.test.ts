// @vitest-environment node

import { joinIndir } from 'foliate-js/epubcfi.js'
import { expect, test } from 'vitest'
import { readTextBook } from './text'

function read(text: string) {
  return readTextBook(new File([text], 'example.txt'))
}

test('recognizes chapter headers and navigates by heading and section CFI', async () => {
  const book = await read('\uFEFFChapter IV. Night\r\nHello.\r第十章 朝\n東京\n第３話　春\n雨')
  expect(book.toc?.map((item) => item.label)).toEqual(['Chapter IV. Night', '第十章 朝', '第３話　春'])
  const section = book.sections[1]
  expect(book.resolveHref(section.id)).toEqual({ index: 1 })
  expect(book.resolveHref('missing')).toBeNull()
  expect(book.resolveCFI(section.cfi)).toEqual({ index: 1 })
  const local = joinIndir(section.cfi, 'epubcfi(/4/4/1:1)')
  expect(book.resolveCFI(local)).toEqual({ index: 1, anchor: expect.any(Function) })
  const html = await (await fetch(await section.load())).text()
  expect(html).toContain('<h2>第十章 朝</h2><p>東京</p>')
  book.destroy()
})

test('plain text is inert, and unloading releases its blob URL', async () => {
  const book = await read('Earth & sky\n\n<script>alert(1)</script>')
  expect(book.sections).toHaveLength(1)
  const [section] = book.sections
  const url = await section.load()
  expect(await section.load()).toBe(url)
  const html = await (await fetch(url)).text()
  expect(html).toContain('<p>Earth &amp; sky</p><p>&lt;script&gt;alert(1)&lt;/script&gt;</p>')
  section.unload()
  await expect(fetch(url)).rejects.toThrow()
  const next = await section.load()
  expect(next).not.toBe(url)
  book.destroy()
  await expect(fetch(next)).rejects.toThrow()
})

test('long chapters split on paragraph boundaries without duplicating headings', async () => {
  const paragraph = 'word '.repeat(6_000).trim()
  const book = await read(`Chapter 1\n${paragraph}\n${paragraph}`)
  expect(book.sections).toHaveLength(2)
  const second = book.sections[1]
  expect(second.size).toBe(paragraph.length)
  const html = await (await fetch(await second.load())).text()
  expect(html).toContain(`<body><p>${paragraph}</p></body>`)
  book.destroy()
})

test('rejects empty text', async () => {
  await expect(read('\r\n\t ')).rejects.toThrow('文本为空')
})

test('very long paragraphs keep every code point when sliced into bounded sections', async () => {
  const original = `${'A'.repeat(47_999)}𠮷${'B'.repeat(56_000)}`
  const book = await read(original)
  const parts = await Promise.all(
    book.sections.map(async (section) => {
      const source = await (await fetch(await section.load())).text()
      return source.match(/<p>([^<]+)<\/p>/)?.[1]
    }),
  )
  expect(parts.length).toBeGreaterThan(1)
  expect(parts.join('')).toEqual(original)
  book.destroy()
})
