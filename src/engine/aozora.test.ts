import { expect, test } from 'vitest'
import { formatAozoraLine, readTextSource, renderTextLine } from './aozora'
import { readTextBook } from './text'

const introduction =
  '本の名前\r\n作者\r\n\r\n--------------------------\r\n【テキスト中に現れる記号について】\r\n（例）本《ほん》\r\n--------------------------\r\n'
const chapter = '［＃５字下げ］一［＃「一」は中見出し］'
const two = '［＃５字下げ］二［＃「二」は中見出し］'

test('reads Aozora metadata, headings and ruby without showing the input guide', async () => {
  const file = new File(
    [introduction, chapter, '\n吾輩《わがはい》は猫《ねこ》である。\n', two, '\n｜きょう《今日》という日。'],
    'a.txt',
  )
  const book = await readTextBook(file)
  expect(book.metadata).toMatchObject({ title: '本の名前', author: '作者' })
  expect(book.toc?.map((entry) => entry.label)).toEqual(['第一章', '第二章'])
  const body = await (await fetch(await book.sections[0].load())).text()
  expect(body).toContain(
    '<h2>一</h2><p><ruby>吾輩<rt>わがはい</rt></ruby>は<ruby>猫<rt>ねこ</rt></ruby>である。</p>',
  )
  expect(body).not.toContain('例')
  book.destroy()
})

test('keeps internal splits out of a numbered Aozora chapter list', async () => {
  const file = new File(
    [introduction, chapter, '\n', `${'猫《ねこ》。'.repeat(500)}\n`.repeat(14), two, '\nおわり。'],
    'b.txt',
  )
  const book = await readTextBook(file)
  expect(book.sections.length).toBeGreaterThan(2)
  expect(book.toc).toHaveLength(2)
  expect(book.resolveHref(book.toc?.at(-1)?.href ?? '')).toEqual({ index: book.sections.length - 1 })
  book.destroy()
})

test('escapes markup in both ruby layers and retains ordinary punctuation in plain text', () => {
  expect(renderTextLine('一番｜猫&犬《<img>》', true)).toBe('一番<ruby>猫&amp;犬<rt>&lt;img&gt;</rt></ruby>')
  expect(renderTextLine('读《雪国》', false)).toBe('读《雪国》')
  expect(formatAozoraLine(chapter)).toEqual({ text: '一', isHeading: true })
})

test('rejects binary and damaged text before importing, decodes BOM tagged UTF-16', async () => {
  await expect(readTextSource(new File([new Uint8Array([15, 0, 30, 0])], 'a.txt'))).rejects.toThrow('二进制')
  await expect(readTextSource(new File([new Uint8Array([0x80, 0x80, 0x80])], 'a.txt'))).rejects.toThrow(
    '编码',
  )
  expect(await readTextSource(new File([new Uint8Array([255, 254, 0x2b, 0x73])], 'a.txt'))).toMatchObject({
    text: '猫',
  })
})

test('recognizes the Shift JIS Aozora header before decoding the story', async () => {
  const guide = Buffer.from('81798365834c83588367928682c98cbb82ea82e98b4c8d8682c982c282a282c4817a', 'hex')
  const file = new File(
    [
      'Title\r\nAuthor\r\n----------------\r\n',
      guide,
      '\r\n----------------\r\n',
      Buffer.from('944c', 'hex'),
    ],
    'reader.txt',
  )
  const result = await readTextSource(file)
  expect(result.metadata).toMatchObject({ title: 'Title', author: 'Author' })
  expect(result.text.trim()).toBe('猫')
})
