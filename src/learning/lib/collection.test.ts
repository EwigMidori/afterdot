import { expect, it } from 'vitest'
import { wordSchema } from '../schema'
import { completePending, defineWord, newWord, rate, toggleKnown, type Word } from '../word'
import { examplesOf, findCollection, upsertWord } from './collection'

const now = Date.UTC(2026, 11, 19)
const first = {
  id: 'run',
  term: 'Run',
  meaning: '经营',
  sentence: 'Run your own store.',
  bookTitle: 'Guide',
  translation: '开自己的店。',
}
const second = {
  ...first,
  id: 'ran',
  term: 'ran',
  lemma: 'run',
  sentence: 'He ran a shop.',
  bookTitle: 'Story',
  translation: '他经营一家商店。',
}

it('旧词条默认中文，同一语境和 ID 的英文卡独立评分、删除并保留旧进度', () => {
  const source = { ...first, term: '読む', sentence: '本を読む。', meaning: 'read' }
  const old = rate(newWord(source, now), 'good', now)
  const legacy = wordSchema.parse({ ...old, explanationLanguage: undefined })
  expect(legacy).toEqual(old)
  expect(legacy.explanationLanguage).toBe('zh-Hans')
  const english = newWord({ ...source, explanationLanguage: 'en' }, now)
  expect(findCollection([legacy], english)).toBeUndefined()
  const saved = upsertWord([legacy], english)
  expect(saved).toHaveLength(2)
  expect(saved[0].id).not.toBe(legacy.id)
  const reviewed = upsertWord(saved, rate(saved[0], 'hard', now))
  expect(reviewed[0].history?.map((entry) => entry.grade)).toEqual(['hard'])
  expect(reviewed.filter((word) => word.id !== saved[0].id)).toEqual([legacy])
})

it('跨语言的在途补全无法写入相同 ID 的新卡', () => {
  const pending = newWord({ ...first, meaning: '' }, now)
  const next = newWord({ ...first, explanationLanguage: 'en', meaning: '' }, now)
  const response = completePending(pending, newWord(first), now)
  expect(upsertWord([next], response)).toEqual([next])
  expect(() => completePending(next, response, now)).toThrow()
})

it('跨书归并相同义项，重复收藏幂等，保留旧卡原书语境与进度', () => {
  const reviewed = rate(newWord(first, now), 'good', now)
  expect(findCollection([reviewed], second)).toEqual({ word: reviewed, sameContext: false })
  const words = upsertWord([reviewed], newWord(second, now + 1))
  expect(words).toHaveLength(1)
  expect(words[0].memory).toEqual(reviewed.memory)
  expect(words[0].history).toEqual(reviewed.history)
  expect(examplesOf(words[0])).toHaveLength(2)
  expect(words[0].contexts?.[0]?.bookTitle).toBe('Story')
  expect(findCollection(words, second)?.sameContext).toBe(true)
  expect(upsertWord(words, newWord(second, now + 2))).toEqual(words)
  const known = toggleKnown(words[0])
  expect(upsertWord([known], newWord(first, now + 3))[0].status).toBe('known')
})

it('相同拼写的不同含义和独立短语分开复习，避免旧 ID 冲突', () => {
  const revised = defineWord(newWord(first, now), '跑步')
  const both = upsertWord([revised], newWord(first, now + 1))
  expect(new Set(both.map((w) => w.id)).size).toBe(2)
  const election = newWord({ ...second, term: 'run', meaning: '竞选' }, now + 2)
  const phrase = newWord({ ...second, term: 'run for office', meaning: '竞选' }, now + 3)
  const all = upsertWord(upsertWord(both, election), phrase)
  expect(all).toHaveLength(4)
  expect(all.map((w) => w.meaning)).toEqual(['竞选', '竞选', '经营', '跑步'])
})
it('同一待补全表达在不同句子中独立保存，仅合并补全成功的同义项', () => {
  const reviewed = rate(newWord(first, now), 'hard', now)
  const pending = newWord({ ...second, meaning: '', translation: '' }, now + 1)
  const other = newWord({ ...second, meaning: '', sentence: 'He ran for mayor.' }, now + 2)
  const all = upsertWord([reviewed, pending], other)
  expect(all).toHaveLength(3)
  const response = completePending(pending, newWord(second), now + 3)
  const merged = upsertWord(all, response)
  expect(merged).toHaveLength(2)
  expect(merged[0]).toMatchObject({ id: reviewed.id, memory: reviewed.memory, history: reviewed.history })
  expect(merged[0].contexts?.[0]?.translation).toBe(second.translation)
  expect(merged[1]).toMatchObject({ sentence: other.sentence, status: 'pending' })
  expect(merged[0]).not.toHaveProperty('requirePending')
})
it('在途补全不会恢复删除的记录或覆盖已选义项和后续新收藏', () => {
  const source = newWord({ ...first, meaning: '' }, now)
  const response = completePending(source, newWord(first, now + 5), now + 6)
  const cases: Word[][] = [
    [],
    [defineWord(source, '跑步')],
    [toggleKnown(source)],
    [{ ...source, created: now + 1 }],
  ]
  for (const words of cases) expect(upsertWord(words, response)).toBe(words)
  expect(upsertWord([source], response)[0]).toMatchObject({
    id: first.id,
    meaning: '经营',
    status: 'learning',
  })
})
it('两个具有复习记录的词条编辑成相同义项时保留已有义项卡和两组历史', () => {
  const reviewed = rate(newWord(first, now), 'good', now)
  const other = rate(newWord({ ...second, meaning: '跑步' }, now + 1), 'easy', now + 2)
  const [joined, ...others] = upsertWord([reviewed, other], defineWord(other, '经营'))
  expect(others).toHaveLength(0)
  expect(joined.history).toHaveLength(2)
  expect(joined.memory).toEqual(reviewed.memory)
  expect(examplesOf(joined)).toHaveLength(2)
})
it('调度快照和 JSON 备份可用同一校验入口还原日期并拒绝错误卡片', () => {
  const recorded = rate(newWord(first, now), 'easy', now)
  expect(recorded.history?.length).toBe(1)
  const restored = wordSchema.parse(JSON.parse(JSON.stringify(recorded)))
  expect(restored.memory?.due).toBeInstanceOf(Date)
  expect(restored.history?.[0]?.reviewed).toBeInstanceOf(Date)
  expect(restored.history?.[0]?.due).toBeInstanceOf(Date)
  expect(restored).toEqual(recorded)
  expect(wordSchema.safeParse({ ...recorded, memory: undefined }).success).toBe(false)
  expect(wordSchema.safeParse({ ...recorded, memory: { ...recorded.memory, due: null } }).success).toBe(false)
  expect(
    wordSchema.safeParse({ ...recorded, memory: { ...recorded.memory, due: '2026-02-29T12:00:00Z' } })
      .success,
  ).toBe(false)
  expect(wordSchema.safeParse({ ...recorded, status: 'pending' }).success).toBe(false)
})
