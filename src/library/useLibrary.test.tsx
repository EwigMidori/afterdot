// @vitest-environment jsdom
import 'fake-indexeddb/auto'
import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { IDBDatabase } from 'fake-indexeddb'
import { deleteDB } from 'idb'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newWord } from '../learning/word'
import { readLibrary } from './data'
import { sortBooks } from './shelfSort'
import { useLibrary } from './useLibrary'

beforeEach(async () => {
  await deleteDB('afterdot-library')
})
afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

function word(id: string) {
  return newWord(
    {
      id,
      term: id,
      meaning: id,
      sentence: `${id}!`,
      translation: id,
      bookTitle: 'Book',
    },
    1000,
  )
}

it('批量保存与删除各只提交一次书库写入和一次变更通知', async () => {
  const changes = vi.fn()
  window.addEventListener('afterdot:library-changed', changes)
  const { result } = renderHook(() => useLibrary('en', ''))
  await waitFor(() => expect(result.current.state.status).toBe('ready'))

  const writes = vi.spyOn(IDBDatabase.prototype, 'transaction')
  await act(async () => {
    await result.current.saveWordsBatch([word('one'), word('two')])
  })
  expect(writes).toHaveBeenCalledTimes(1)
  expect(changes).toHaveBeenCalledTimes(1)
  if (result.current.state.status !== 'ready') throw new Error('library is not ready')
  expect(result.current.state.library.words.map((item) => item.id).sort()).toEqual(['one', 'two'])

  await act(async () => {
    await result.current.deleteWordsBatch(['one', 'two'])
  })
  expect(writes).toHaveBeenCalledTimes(2)
  expect(changes).toHaveBeenCalledTimes(2)
  if (result.current.state.status !== 'ready') throw new Error('library is not ready')
  expect(result.current.state.library.words).toEqual([])
  expect((await readLibrary('en')).words).toEqual([])
  window.removeEventListener('afterdot:library-changed', changes)
})

it('打开书籍刷新 lastOpenedAt 后按最近打开排序立即置顶', async () => {
  const initial = await readLibrary('en')
  const target = initial.books.at(-1)
  if (!target) throw new Error('missing built-in book')
  const { result } = renderHook(() => useLibrary('en', ''))
  await waitFor(() => expect(result.current.state.status).toBe('ready'))

  await act(async () => {
    await result.current.touchOpened(target.id)
  })
  if (result.current.state.status !== 'ready') throw new Error('library is not ready')
  expect(sortBooks(result.current.state.library.books, 'recent')[0].id).toBe(target.id)
  const saved = (await readLibrary('en')).books.find((item) => item.id === target.id)
  expect(saved?.lastOpenedAt).toEqual(expect.any(Number))
})

it('阅读更新会自动写入 lastOpenedAt', async () => {
  const initial = await readLibrary('en')
  const target = initial.books[0]
  const { result } = renderHook(() => useLibrary('en', target.id))
  await waitFor(() => expect(result.current.state.status).toBe('ready'))

  await act(async () => {
    result.current.update(target.id, { bookmarks: [] })
  })
  await vi.waitFor(async () => {
    const saved = (await readLibrary('en')).books.find((item) => item.id === target.id)
    expect(saved?.lastOpenedAt).toEqual(expect.any(Number))
  })
})
