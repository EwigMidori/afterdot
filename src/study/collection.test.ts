import { expect, it, vi } from 'vitest'
import { upsertWord, type Word } from '../learning/word'
import { collection, type Meaning } from './collection'

const entry = { term: 'run', meaning: '经营', sentence: 'I run a shop.', bookTitle: 'A', translation: '' }
const answer = {
  gloss: '经营',
  lemma: 'run',
  pronunciation: 'rʌn',
  translation: '我经营一家商店。',
}
function create() {
  let words: Word[] = []
  let count = 0
  const cancelledPending = new Set<string>()
  return {
    view: () =>
      collection(words, {
        createId: () => String(++count),
        report: vi.fn(),
        cancelledPending,
        save: async (word) => {
          words = upsertWord(words, word)
        },
        remove: async (id) => {
          words = words.filter((item) => item.id !== id)
        },
      }),
    read: () => words,
    remove: () => {
      words = []
    },
  }
}
it('同义项跨书追加上下文，重复点同处收藏保持同一记录', async () => {
  const shelf = create()
  await shelf.view().collect(entry)
  const second = { ...entry, bookTitle: 'B', sentence: 'We run a school.' }
  expect(shelf.view().status(second)).toBe('another')
  await shelf.view().collect(second)
  await shelf.view().collect(second)
  expect(shelf.read()).toHaveLength(1)
  expect(shelf.read()[0].contexts?.[0].bookTitle).toBe('B')
  expect(shelf.view().status(entry)).toBe('collected')
})
it('切换查询后只补全原先收藏的词，删除后返回的结果不会使它重新出现', async () => {
  const shelf = create()
  let finish: (result: Meaning) => void = () => undefined
  const response = new Promise<Meaning>((resolve) => {
    finish = resolve
  })
  const first = shelf.view().collect({ ...entry, meaning: '' }, () => response)
  await shelf.view().collect({ ...entry, term: 'shop', meaning: '商店' })
  finish(answer)
  await first
  expect(shelf.read().find((w) => w.term === 'run')?.meaning).toBe('经营')
  expect(shelf.read().find((w) => w.term === 'shop')?.meaning).toBe('商店')
  const last = shelf.view().collect({ ...entry, meaning: '', sentence: 'I run a cafe.' }, () => response)
  shelf.remove()
  await last
  expect(shelf.read()).toHaveLength(0)
})
it('uncollect deletes single-context entries, trims multi-context entries promoting primary, and blocks late pending save', async () => {
  const shelf = create()
  expect(await shelf.view().uncollect(entry)).toBe(false)

  await shelf.view().collect(entry)
  const second = { ...entry, bookTitle: 'B', sentence: 'We run a school.' }
  await shelf.view().collect(second)
  expect(shelf.read()).toHaveLength(1)
  expect(shelf.read()[0].contexts).toHaveLength(1)

  // Removing primary example keeps second example promoted to primary.
  expect(await shelf.view().uncollect(entry)).toBe(true)
  expect(shelf.read()).toHaveLength(1)
  expect(shelf.read()[0].bookTitle).toBe('B')
  expect(shelf.read()[0].sentence).toBe('We run a school.')
  expect(shelf.read()[0].contexts).toBeUndefined()

  // Removing the last remaining example deletes the entire word record.
  expect(await shelf.view().uncollect(second)).toBe(true)
  expect(shelf.read()).toHaveLength(0)

  // Removing a secondary example must not let upsertWord merge it back.
  await shelf.view().collect(entry)
  await shelf.view().collect(second)
  expect(await shelf.view().uncollect(second)).toBe(true)
  expect(shelf.read()).toHaveLength(1)
  expect(shelf.read()[0].bookTitle).toBe('A')
  expect(shelf.read()[0].contexts).toBeUndefined()
  expect(await shelf.view().uncollect(entry)).toBe(true)
  expect(shelf.read()).toHaveLength(0)

  // Race: uncollect before async pending completion resolves must prevent re-saving the removed word.
  let finishPending: (result: Meaning) => void = () => undefined
  const pendingResponse = new Promise<Meaning>((resolve) => {
    finishPending = resolve
  })
  const pendingEntry = { ...entry, meaning: '', sentence: 'They run a bakery.' }
  const collectPromise = shelf.view().collect(pendingEntry, () => pendingResponse)
  await Promise.resolve()
  expect(shelf.read()).toHaveLength(1)
  expect(await shelf.view().uncollect(pendingEntry)).toBe(true)
  expect(shelf.read()).toHaveLength(0)

  finishPending(answer)
  await collectPromise
  expect(shelf.read()).toHaveLength(0)
})
