// @vitest-environment node
import 'fake-indexeddb/auto'
import { deleteDB, openDB } from 'idb'
import { beforeEach, expect, it } from 'vitest'
import { newWord, rate } from '../../learning/word'
import { commitLibrary, libraryRevision, readFile, readLibrary, replaceIfCurrent, settings } from '../data'

beforeEach(() => deleteDB('afterdot-library'))

const now = Date.UTC(2026, 10, 29)
const reviewed = rate(
  newWord(
    {
      id: 'one',
      term: '猫',
      meaning: '猫',
      sentence: '猫は眠る。',
      translation: '猫在睡觉。',
      bookTitle: '冬',
    },
    now,
  ),
  'good',
  now,
)

it('升级 v1 书库时给两个档案的旧词条补中文标记，保留复习记录、位置和原书', async () => {
  const db = await openDB('afterdot-library', 1, {
    upgrade(db) {
      for (const name of ['shelves', 'study', 'files', 'positions', 'bookmarks']) db.createObjectStore(name)
    },
  })
  const { explanationLanguage, ...word } = reviewed
  expect(explanationLanguage).toBe('zh-Hans')
  const mark = { cfi: 'chapter-2', progress: 0.53, chapter: '二' }
  for (const profile of ['en', 'ja']) {
    const id = `book-${profile}`
    const key = [profile, id]
    await db.put('shelves', [{ id, profile, title: '冬', author: 'A', format: 'txt' }], profile)
    await db.put('positions', mark, key)
    await db.put('bookmarks', [mark], key)
    await db.put('files', new Blob([`冬${profile}`]), key)
    await db.put('study', { words: [word], familiar: ['冬'] }, profile)
  }
  db.close()
  for (const profile of ['ja', 'en'] as const) {
    const { books, words, familiar } = await readLibrary(profile)
    expect(words).toEqual([reviewed])
    expect(familiar).toEqual(['冬'])
    expect(books[0]).toMatchObject({ progress: 0.53, cfi: 'chapter-2', bookmarks: [mark] })
    expect(await (await readFile(books[0])).text()).toBe(`冬${profile}`)
  }
  const upgraded = await openDB('afterdot-library')
  try {
    expect(upgraded.version).toBe(2)
    expect(await upgraded.get('study', 'ja')).toEqual({ words: [reviewed], familiar: ['冬'] })
  } finally {
    upgraded.close()
  }
})

it('设置缺省或组合非法时使用中文，日语档案支持英语解释', () => {
  expect(settings.parse({}).explanationLanguage).toBe('zh-Hans')
  expect(settings.parse({ profile: 'en', explanationLanguage: 'en' }).explanationLanguage).toBe('zh-Hans')
  expect(settings.parse({ profile: 'ja', explanationLanguage: 'en' }).explanationLanguage).toBe('en')
})

it('第二个档案异常时，撤销 v1 数据库版本与首个档案的更新', async () => {
  const db = await openDB('afterdot-library', 1, {
    upgrade(store) {
      store.createObjectStore('study')
    },
  })
  const first = { words: [{ id: 'one' }], familiar: ['one'] }
  await db.put('study', first, 'en')
  await db.put('study', { words: null }, 'ja')
  db.close()
  await expect(readLibrary('en')).rejects.toMatchObject({ name: 'AbortError' })
  const original = await openDB('afterdot-library')
  try {
    expect(original.version).toBe(1)
    expect(await original.get('study', 'en')).toEqual(first)
  } finally {
    original.close()
  }
})

it('拒绝用旧云快照覆盖进行中或已提交的本机复习', async () => {
  const before = libraryRevision()
  const empty = { books: [], words: [], familiar: [] }
  const replace = (revision: number) => replaceIfCurrent({ en: empty, ja: empty }, new Map(), revision)
  const pending = commitLibrary('ja', (previous) => ({ ...previous, words: [reviewed] }))
  expect(await replace(before)).toBe(false)
  await pending
  expect(await replace(before)).toBe(false)
  expect((await readLibrary('ja')).words).toEqual([reviewed])
  expect(await replace(libraryRevision())).toBe(true)
  expect((await readLibrary('ja')).words).toEqual([])
})
