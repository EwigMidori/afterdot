import { expect, it } from 'vitest'
import { collectionLookup, findCollection, newWord, rate, upsertWord, type Word } from '../word'

const sentence = 'I run a shop.'
const source = {
  id: 'book-1',
  term: 'run',
  lemma: 'run',
  meaning: '经营',
  bookTitle: 'A',
  sentence,
  translation: '我经营一家店。',
}
const now = Date.UTC(2026, 11, 19)
const expanded = { ...source, id: 'book-2', meaning: '经营、开办（店铺、企业）' }
const saved = rate(newWord(source, now), 'good', now)

it('日英词条只合并同一首义，分开保存不同词性、限定词和独立义项', () => {
  const entry = newWord(
    {
      ...source,
      term: '読む',
      lemma: '読む',
      sentence: '本を読む。',
      translation: 'I read a book.',
      explanationLanguage: 'en',
      meaning: 'v. read (a book)',
    },
    now,
  )
  const lookup = collectionLookup([entry])
  for (const meaning of ['READ.', 'read; peruse', 'read, study', 'v. read (a book)']) {
    expect(lookup({ ...entry, meaning })?.sameContext).toBe(true)
  }
  for (const meaning of ['read aloud', 'n. read', 'read (the room)', 'peruse, read', 'predict']) {
    expect(lookup({ ...entry, meaning })).toBeUndefined()
  }
  const second = newWord(
    {
      ...entry,
      id: '2',
      meaning: 'read; peruse',
      sentence: '雑誌を読む。',
      translation: 'I read a magazine.',
    },
    now,
  )
  const merged = upsertWord([entry], second)
  expect(merged).toHaveLength(1)
  expect(merged[0].contexts?.[0]?.translation).toBe(second.translation)
  const other = newWord({ ...entry, id: '3', meaning: 'predict' }, now)
  const reviewed = upsertWord(upsertWord(merged, other), rate(other, 'good', now))
  expect(reviewed.map((word) => word.memory?.repetitions)).toEqual([1, 0])
})

it('单词与句译使用同一主释义时显示已收藏，保留手动选定的释义和复习进度', () => {
  for (const meaning of [
    '经营、开办（店铺、企业）',
    '经营，管理',
    'vt. 经营；管理',
    '经营（企业）',
    '经营。',
  ]) {
    const incoming = { ...expanded, meaning }
    expect(collectionLookup([saved])(incoming)).toEqual({ word: saved, sameContext: true })
    expect(findCollection([newWord(incoming, now)], source)?.sameContext).toBe(true)
    const words = upsertWord([saved], newWord(incoming, now + 1))
    expect(words).toHaveLength(1)
    expect(words[0].meaning).toBe('经营')
    expect(words[0].memory).toEqual(saved.memory)
    expect(words[0].history).toEqual(saved.history)
  }
})
it('同一句中明确选出的跑、经营、竞选各自独立', () => {
  const lookup = collectionLookup([saved])
  const independent = ['跑', '竞选', '竞选、经营', '经营权', '由他人经营', '参与经营']
  for (const meaning of independent) expect(lookup({ ...expanded, meaning })).toBeUndefined()
  const words = independent
    .slice(0, 2)
    .reduce(
      (items, meaning) => upsertWord(items, newWord({ ...expanded, id: meaning, meaning }, now + 1)),
      [saved],
    )
  expect(words).toHaveLength(3)
  expect(collectionLookup(words)(expanded)?.word.id).toBe(saved.id)
  expect(collectionLookup(words)({ ...expanded, meaning: '跑' })?.word.id).toBe('跑')
})
it('存在多个冲突限定词时不猜测归属，单独评分保持原先两个进度', () => {
  const a = newWord({ ...source, meaning: '经营（店铺）' }, now)
  const b = newWord({ ...expanded, meaning: '经营（公众号）' }, now)
  expect(collectionLookup([a, b])(source)).toBeUndefined()
  const updated = upsertWord([a, b], rate(a, 'good', now))
  expect(updated).toHaveLength(2)
  expect(updated[0].memory?.repetitions).toBe(1)
  expect(updated[1].memory?.repetitions).toBe(0)
})
it('全释义完全相同时优先匹配原卡，词性或限定词冲突时保留独立义项', () => {
  const detailed = newWord(expanded, now)
  const exact = collectionLookup([detailed, saved])
  expect(exact(source)?.word.id).toBe(saved.id)
  expect(exact(expanded)?.word.id).toBe(detailed.id)
  expect(
    collectionLookup([{ ...saved, meaning: 'n. 经营' }])({ ...source, meaning: 'v. 经营' }),
  ).toBeUndefined()
  expect(
    collectionLookup([{ ...saved, meaning: '经营（门店）' }])({ ...source, meaning: '经营（账号）' }),
  ).toBeUndefined()
  expect(collectionLookup([{ ...saved, meaning: '跑' }])({ ...source, meaning: '跑、奔跑' })).toBeUndefined()
})
it('日语活用词跨书共享义项，保留原句、假名和译文，同一书中语义相近的其他义项独立', () => {
  const word = newWord(
    {
      ...source,
      term: '読んだ',
      lemma: '読む',
      reading: 'よんだ',
      meaning: '阅读',
      sentence: '昨日、この本を読んだ。',
      translation: '昨天读了这本书。',
    },
    now,
  )
  const another = {
    ...expanded,
    term: '読む',
    reading: 'よむ',
    lemma: '読む',
    sentence: '私は新聞を読む。',
    meaning: '阅读；朗读',
    translation: '我读报纸。',
    bookTitle: 'B',
  }
  const lookup = collectionLookup([word])
  expect(lookup(another)?.sameContext).toBe(false)
  const merged = upsertWord([word], newWord(another, now + 10))
  expect(merged).toHaveLength(1)
  expect(merged[0].reading).toBe('よんだ')
  expect(merged[0].contexts?.[0]?.reading).toBe('よむ')
  expect(merged[0].contexts?.[0]?.translation).toBe('我读报纸。')
  expect(collectionLookup(merged)(another)?.sameContext).toBe(true)
  expect(collectionLookup(merged)({ ...another, meaning: '揣测' })).toBeUndefined()
})
it('查询索引与事务内匹配在五千条词库中一致，索引只用于创建时的快照', () => {
  const words: Word[] = Array.from({ length: 5000 }, (_, i) => ({
    ...saved,
    id: String(i),
    term: `test${i}`,
    lemma: `test${i}`,
  }))
  words.push(saved)
  const indexed = collectionLookup(words)
  for (const input of [
    expanded,
    source,
    { ...source, meaning: '竞选' },
    { ...source, meaning: '' },
    words[4999],
  ]) {
    expect(indexed(input)).toEqual(findCollection(words, input))
  }
  const next = upsertWord(words, newWord({ ...expanded, id: 'next', meaning: '竞选' }))
  expect(indexed({ ...source, meaning: '竞选' })).toBeUndefined()
  expect(collectionLookup(next)({ ...source, meaning: '竞选' })?.word.id).toBe('next')
})
