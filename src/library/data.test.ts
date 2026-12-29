import 'fake-indexeddb/auto'
import { IDBDatabase, IDBObjectStore } from 'fake-indexeddb'
import { deleteDB } from 'idb'
import { beforeEach, expect, it, vi } from 'vitest'
import { bookFileAccept, bookFormat, bookMime } from '../engine/formats'
import { newWord, rate, upsertWord } from '../learning/word'
import {
  type Book,
  commitLibrary,
  importFile,
  type Library,
  readFile,
  readLibrary,
  replaceLibraries,
  settings,
  updateReading,
} from './data'

beforeEach(async () => {
  await deleteDB('afterdot-library')
})

it('keeps both concurrent writes and restores Date values after opening the database again', async () => {
  const create = (id: string) =>
    commitLibrary('en', (prev) => ({
      ...prev,
      words: [
        ...prev.words,
        newWord({
          id,
          term: id,
          meaning: '语境义',
          sentence: 'An example',
          bookTitle: 'A book',
          translation: '例句',
        }),
      ],
    }))
  await Promise.all([create('first'), create('second')])
  const saved = await readLibrary('en')
  expect(saved.words.map((word) => word.id)).toEqual(['first', 'second'])
  expect(saved.words[0].memory?.due).toBeInstanceOf(Date)
  expect((await readLibrary('ja')).words).toHaveLength(0)
})
it('allows only supported language profiles and bounded type sizes', () => {
  expect(settings.parse({ fontSize: -200, profile: 'unknown' })).toMatchObject({
    profile: 'en',
    fontSize: 20,
  })
})

const novel: Book = {
  id: 'novel',
  profile: 'en',
  title: 'Evening',
  author: 'Reader',
  format: 'txt',
  progress: 0.1,
  cfi: 'first',
  bookmarks: [],
}
function testLibraries() {
  const libraries: { en: Library; ja: Library } = {
    en: { books: [novel], words: [], familiar: ['speaking'] },
    ja: { books: [], words: [], familiar: ['仕事'] },
  }
  return libraries
}
const source = new File(['A cold evening.'], 'Evening.txt', { type: 'text/plain' })
it.each(['mobi', 'azw3'] as const)('书架重开后保留 %s 格式、原书字节及书签', async (format) => {
  const bytes = new Uint8Array([0, 255, 8, 3, 1])
  const file = new File([bytes], `title.v2.${format.toUpperCase()}`, { type: 'application/octet-stream' })
  expect(bookFormat(file.name)).toBe(format)
  expect(bookFileAccept.split(',')).toContain(`.${format}`)
  const libraries = testLibraries()
  libraries.en.books = [{ ...novel, format }]
  await replaceLibraries(libraries, new Map([[novel.id, file]]))
  const mark = { cfi: 'epubcfi(/6/2)', progress: 0.26, chapter: 'One' }
  await updateReading('en', novel.id, { bookmarks: [mark] })
  const [reopened] = (await readLibrary('en')).books
  expect(reopened).toMatchObject({ format, bookmarks: [mark] })
  const original = await readFile(reopened)
  expect(original.name).toBe(`Evening.${format}`)
  expect(original.type).toBe(bookMime(format))
  expect(new Uint8Array(await original.arrayBuffer())).toEqual(bytes)
})

it('仅按支持的书籍扩展名分派解析器，损坏的书不会加入书架', async () => {
  for (const name of ['mobi', 'book.azw', 'file.mobi.bak', 'book.azw3\n', 'x.pdf'])
    expect(bookFormat(name)).toBeUndefined()
  const before = await readLibrary('en')
  for (const name of ['book.mobi', 'book.azw3'])
    await expect(importFile(new File(['invalid'], name), 'en')).rejects.toThrow(/MOBI|AZW3/)
  expect(await readLibrary('en')).toEqual(before)
})

it('翻页仅打开独立阅读表并保留书签，更新熟词时保留最新进度', async () => {
  await replaceLibraries(testLibraries(), new Map([[novel.id, source]]))
  const inspect = vi.spyOn(IDBDatabase.prototype, 'transaction')
  try {
    await updateReading('en', 'novel', { cfi: 'second', progress: 0.25 })
    expect(inspect).toHaveBeenCalledOnce()
    expect(inspect.mock.calls[0][0]).toEqual(['positions', 'bookmarks'])
  } finally {
    inspect.mockRestore()
  }
  await updateReading('en', 'novel', { bookmarks: [{ cfi: 'second', chapter: 'Two', progress: 0.25 }] })
  await updateReading('en', 'novel', { cfi: 'third', progress: 0.55 })
  await commitLibrary('en', (old) => ({ ...old, familiar: ['test'] }))
  const restored = await readLibrary('en')
  expect(restored.books[0]).toMatchObject({ cfi: 'third', progress: 0.55, bookmarks: [{ cfi: 'second' }] })
  expect(await (await readFile(novel)).text()).toBe('A cold evening.')
  await expect(updateReading('ja', 'novel', { progress: 0.8 })).rejects.toThrow()
  await expect(updateReading('en', 'novel', { progress: 2 })).rejects.toThrow()
  await expect(readFile({ ...novel, profile: 'ja' })).rejects.toThrow()
  expect(await readLibrary('en')).toEqual(restored)
})

it('恢复前拒绝缺文件、错误语言和重复 ID，保留所有已有档案和原书', async () => {
  const libraries = testLibraries()
  const inputs = new Map([[novel.id, source]])
  await replaceLibraries(libraries, inputs)
  await expect(replaceLibraries(libraries, new Map())).rejects.toThrow()
  const mismatch = { ...libraries, ja: { ...libraries.ja, books: [novel] } }
  await expect(replaceLibraries(mismatch, inputs)).rejects.toThrow()
  const duplicate = { ...libraries, en: { ...libraries.en, books: [novel, novel] } }
  await expect(replaceLibraries(duplicate, inputs)).rejects.toThrow()
  expect(await readLibrary('en')).toEqual(libraries.en)
  expect(await readLibrary('ja')).toEqual(libraries.ja)
  expect(await (await readFile(novel)).text()).toBe('A cold evening.')
})

it('导入先校验正文，错误输入不会留在书架', async () => {
  const before = await readLibrary('en')
  await expect(importFile(new File(['  '], 'empty.txt'), 'en')).rejects.toThrow()
  await expect(importFile(new File(['bad'], 'unsupported.abc'), 'en')).rejects.toThrow()
  expect(await readLibrary('en')).toEqual(before)
  const { book } = await importFile(source, 'en')
  expect(await (await readFile(book)).text()).toEqual('A cold evening.')
  await commitLibrary(
    'en',
    (library) => ({ ...library, books: library.books.filter((b) => b.id !== book.id) }),
    { kind: 'remove', id: book.id },
  )
  expect(await readLibrary('en')).toEqual(before)
  await expect(readFile(book)).rejects.toThrow()
})

it('删除内置样书后再次打开同档案，保持删除状态', async () => {
  const initial = await readLibrary('en')
  expect(initial.books.length).toBeGreaterThan(0)
  await commitLibrary('en', (library) => ({ ...library, books: [] }))
  expect((await readLibrary('en')).books).toEqual([])
})

it('交错保存进度、书签、评分和新语境，保留同一义项的单份复习进度', async () => {
  const now = Date.UTC(2026, 11, 19)
  const first = newWord(
    {
      id: 'first',
      lemma: 'run',
      term: 'runs',
      sentence: 'He runs a shop.',
      bookTitle: 'Shops',
      translation: '他经营一家商店。',
      meaning: '经营',
    },
    now,
  )
  const another = newWord(
    {
      id: 'second',
      lemma: 'run',
      term: 'ran',
      sentence: 'She ran a business.',
      bookTitle: 'Ventures',
      translation: '她经营一家企业。',
      meaning: '经营',
    },
    now + 5,
  )
  const newSense = newWord(
    {
      id: 'campaign',
      lemma: 'run',
      term: 'ran',
      sentence: 'She ran for mayor.',
      bookTitle: 'City Hall',
      translation: '她竞选市长。',
      meaning: '竞选',
    },
    now + 10,
  )
  const initial = testLibraries()
  initial.en.words = [first]
  await replaceLibraries(initial, new Map([[novel.id, source]]))
  const update = (word: typeof first) =>
    commitLibrary('en', (prev) => ({ ...prev, words: upsertWord(prev.words, word) }))
  const firstMark = { cfi: 'opening', chapter: 'Chapter I', progress: 0.25 }
  const reviewed = rate(first, 'good', now + 50)
  await Promise.all([
    updateReading('en', novel.id, { cfi: 'opening', progress: 0.25 }),
    update(another),
    updateReading('en', novel.id, { bookmarks: [firstMark] }),
    update(reviewed),
    update(another),
    update(newSense),
    updateReading('en', novel.id, { cfi: 'middle', progress: 0.5 }),
  ])
  const state = await readLibrary('en')
  expect(state.books[0]).toMatchObject({ progress: 0.5, cfi: 'middle', bookmarks: [firstMark] })
  expect(state.words).toHaveLength(2)
  const revised = state.words.find((word) => word.id === first.id)
  expect(revised?.contexts).toHaveLength(1)
  expect(revised?.contexts?.[0].sentence).toBe(another.sentence)
  expect(revised?.memory).toEqual(reviewed.memory)
  expect(revised?.history).toEqual(reviewed.history)
  expect(state.words.find((word) => word.id === newSense.id)?.memory?.repetitions).toBe(0)
  expect((await readLibrary('ja')).words).toHaveLength(0)
})

it('恢复过程中第二个档案写入失败，回滚已清空的原书和首个档案', async () => {
  const existing = testLibraries()
  await replaceLibraries(existing, new Map([[novel.id, source]]))
  const replacement = testLibraries()
  replacement.en.books = []
  replacement.en.familiar = ['replacement']
  const persist = IDBObjectStore.prototype.put
  const trap = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (
    this: IDBObjectStore,
    value,
    key,
  ) {
    if (this.name === 'shelves' && key === 'ja')
      throw new DOMException('Test quota exceeded', 'QuotaExceededError')
    return persist.call(this, value, key)
  })
  try {
    await expect(replaceLibraries(replacement, new Map())).rejects.toThrow('Test quota exceeded')
  } finally {
    trap.mockRestore()
  }
  expect(await readLibrary('en')).toEqual(existing.en)
  expect(await readLibrary('ja')).toEqual(existing.ja)
  expect(await (await readFile(novel)).text()).toBe(await source.text())
})

it('导入新书写入 addedAt，打开后只更新 lastOpenedAt 并保留原位置', async () => {
  const before = Date.now()
  const { book } = await importFile(source, 'en')
  expect(book.addedAt).toBeGreaterThanOrEqual(before)
  expect(book.lastOpenedAt).toBeUndefined()

  await updateReading('en', book.id, { progress: 0.3, cfi: 'here', lastOpenedAt: 1234 })
  await updateReading('en', book.id, { lastOpenedAt: 5678 })
  const saved = (await readLibrary('en')).books.find((item) => item.id === book.id)
  expect(saved).toMatchObject({ addedAt: book.addedAt, lastOpenedAt: 5678, progress: 0.3, cfi: 'here' })
})

it('新档案只放对应语言的内置书，重复打开保持相同顺序和书籍数量', async () => {
  for (const lang of ['en', 'ja'] as const) {
    const first = await readLibrary(lang)
    const reopened = await readLibrary(lang)
    expect(first.books.some((b) => b.chapters === 3)).toBe(true)
    expect(first.books.every((book) => book.profile === lang)).toBe(true)
    expect(reopened.books.map((b) => b.id)).toEqual(first.books.map((b) => b.id))
  }
})
