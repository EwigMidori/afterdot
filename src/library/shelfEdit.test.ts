import 'fake-indexeddb/auto'
import { deleteDB } from 'idb'
import { beforeEach, expect, it } from 'vitest'
import { readLibrary, updateReading } from './data'
import { applyShelfChange, MissingBook } from './shelfEdit'

beforeEach(async () => {
  await deleteDB('afterdot-library')
})

it('电脑改名使用已提交的最新进度和书签，移除只影响当前档案', async () => {
  const original = await readLibrary('en')
  const japanese = await readLibrary('ja')
  const { signal } = new AbortController()
  const { id } = original.books[0]
  const reading = {
    progress: 0.42,
    cfi: 'location',
    bookmarks: [{ progress: 0.42, cfi: 'location', chapter: 'I' }],
  }
  await updateReading('en', id, reading)
  await applyShelfChange('en', original.books, { kind: 'rename', id, title: 'Journey' }, signal)
  const after = await readLibrary('en')
  expect(after.books[0]).toMatchObject({ ...reading, title: 'Journey' })
  await expect(
    applyShelfChange('en', after.books, { kind: 'remove', id: japanese.books[0].id }, signal),
  ).rejects.toBeInstanceOf(MissingBook)
  await applyShelfChange('en', after.books, { kind: 'remove', id }, signal)
  expect((await readLibrary('en')).books).toEqual(original.books.slice(1))
  expect(await readLibrary('ja')).toEqual(japanese)
})

it('已离开的传书面板无法执行迟到的移除命令', async () => {
  const original = await readLibrary('en')
  const scope = new AbortController()
  scope.abort()
  await expect(
    applyShelfChange('en', original.books, { kind: 'remove', id: original.books[0].id }, scope.signal),
  ).rejects.toMatchObject({ name: 'AbortError' })
  expect(await readLibrary('en')).toEqual(original)
})
