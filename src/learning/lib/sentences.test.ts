import { expect, it } from 'vitest'
import { coversSentence, isSentence, wordSchema } from '../schema'
import { collectionLookup, completePending, defineWord, newWord, rate, upsertWord } from '../word'
import { examplesOf } from './collection'

const source =
  'On the first day of spring, we set out a row of empty pots, filled each one with soil, and planted a sunflower seed in the middle.'
const capture = {
  id: 'sunflower',
  term: source,
  sentence: source,
  bookTitle: 'The Blue Shed on Fernhill Row',
  meaning: '春天的第一天，我们摆好一排空花盆，逐个填上土，在每盆中央种下一粒葵花籽。',
  translation: '',
}

it('识别旧整句，保留单词、短语和用户明确选择的类型', () => {
  expect(isSentence(capture)).toBe(true)
  expect(isSentence({ ...capture, kind: 'word' })).toBe(false)
  expect(isSentence({ term: 'Stop', sentence: 'Stop!', kind: 'sentence' })).toBe(true)
  for (const term of ['Stop', 'Stop!', '駅', '駅。', 'コンピューター。', 'ありがとう。', 'at the station']) {
    expect(isSentence({ term, sentence: term })).toBe(false)
  }
  expect(isSentence({ term: '猫は眠る', sentence: '「猫は眠る。」' })).toBe(true)
  expect(coversSentence({ term: 'I   run', sentence: '“I run.”' })).toBe(true)
  expect(coversSentence({ term: 'run', sentence: 'I run.' })).toBe(false)
  expect(coversSentence({ term: '!', sentence: '!' })).toBe(false)
  expect(wordSchema.safeParse({ ...newWord(capture), kind: 'other' }).success).toBe(false)
})

it('同一原文与释义保存为整句和词语时，各自保留复习历史与来源', () => {
  const old = wordSchema.parse(JSON.parse(JSON.stringify(rate(newWord(capture, 1000), 'good', 1000))))
  const phrase = newWord({ ...capture, kind: 'word' }, 1000)
  const sentence = newWord({ ...capture, kind: 'sentence' }, 1000)
  const lookup = collectionLookup([old])
  expect(lookup(phrase)).toBeUndefined()
  expect(lookup(sentence)?.sameContext).toBe(true)
  const both = upsertWord([old], phrase)
  expect(both).toHaveLength(2)
  expect(both[0].id).not.toBe(old.id)
  const updated = upsertWord(both, rate(both[0], 'easy', 1000))
  const another = newWord({ ...sentence, bookTitle: 'Other' }, 2000)
  const merged = upsertWord(updated, another)
  expect(merged).toHaveLength(2)
  expect(merged[0].history).toEqual(old.history)
  expect(merged[0].memory).toEqual(old.memory)
  expect(examplesOf(merged[0]).map(isSentence)).toEqual([true, true])
  expect(merged[1].history?.[0].grade).toBe('easy')
})

it('补全整句时更新译文，迟到结果跳过同 ID 的单词，手动改译保留复习日期', () => {
  const pending = newWord({ ...capture, kind: 'sentence', meaning: '' }, 1000)
  const answer = newWord({ ...capture, kind: 'sentence' }, 2000)
  const completed = completePending(pending, answer, 2000)
  const phrase = newWord({ ...pending, kind: 'word' }, 1000)
  expect(upsertWord([phrase], completed)).toEqual([phrase])
  expect(() => completePending(phrase, answer)).toThrow()
  expect(completed.translation).toBe(answer.meaning)
  const reviewed = rate(completed, 'hard', 2000)
  const edited = defineWord(
    reviewed,
    '入春第一天，我们把空盆排成一行，装好土，在每盆正中种下一粒向日葵种子。',
  )
  expect(edited.translation).toBe(edited.meaning)
  expect(edited.memory).toEqual(reviewed.memory)
  expect(edited.history).toEqual(reviewed.history)
})
