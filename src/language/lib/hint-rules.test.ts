import { expect, it } from 'vitest'
import { newWord, toggleKnown } from '../../learning/word'
import { prepareHintRules } from './hint-rules'

function hintRules(settings: Parameters<typeof prepareHintRules>[0]) {
  const pending = prepareHintRules(settings)
  let step = pending.next()
  while (!step.done) step = pending.next()
  return step.value
}

const levels = new Map([
  ['run', { lemma: 'run', level: 1 }],
  ['runs', { lemma: 'run', level: 1 }],
  ['ran', { lemma: 'run', level: 1 }],
  ['vulnerable', { lemma: 'vulnerable', level: 4 }],
  ['achieved', { lemma: 'achieve', level: 3 }],
  ['読んだ', { lemma: '読む', level: 3 }],
])
const options = { language: 'en', level: 3, levels, familiar: [], words: [] } as const
const saved = newWord({
  id: 'candidate',
  term: 'run',
  lemma: 'run',
  meaning: '竞选',
  sentence: 'I run for office.',
  translation: '',
  bookTitle: 'book',
})

it('按水平、词形、熟词和义项筛选提示', () => {
  const sentence = 'I am vulnerable.'
  expect(hintRules(options)(sentence)).toEqual([{ start: 5, end: 15 }])
  expect(hintRules({ ...options, level: 4 })(sentence)).toEqual([])
  expect(hintRules({ ...options, familiar: ['vulnerable'] })(sentence)).toEqual([])
  expect(hintRules({ ...options, level: 2, familiar: ['achieve'] })('I achieved it.')).toEqual([])
  const familiar = { ...options, level: 5, familiar: ['run'], words: [saved] }
  expect(hintRules(familiar)('I run fast.')).toEqual([])
  expect(hintRules(familiar)(saved.sentence)).toEqual([{ start: 2, end: 5 }])
  const known = toggleKnown(saved)
  expect(hintRules({ ...familiar, words: [known] })(saved.sentence)).toEqual([])
})

it('常用词的已知状态和独立短语分开处理，英语时态变化能识别', () => {
  const settings = { ...options, level: 4, familiar: ['run'] }
  const sample = 'His plans ran counter to ours.'
  expect(hintRules(settings)(sample)).toEqual([{ start: 10, end: 24 }])
  expect(hintRules({ ...settings, familiar: ['run counter to'] })(sample)).toEqual([])
})

it('整句学习和掌握状态都与词汇提示独立', () => {
  const sentence = newWord({ ...saved, term: 'run', sentence: 'Run!', kind: 'sentence' })
  expect(hintRules({ ...options, words: [sentence] })('I run fast.')).toEqual([])
  const known = toggleKnown(
    newWord({ ...sentence, term: 'vulnerable', lemma: 'vulnerable', sentence: 'Vulnerable!' }),
  )
  expect(hintRules({ ...options, words: [known] })('I am vulnerable.')).toEqual([{ start: 5, end: 15 }])
})
it('日文活用根据词元判断难度，命中范围包含完整词尾', () => {
  const settings = { ...options, language: 'ja', level: 2 } as const
  const sample = '本を読んだ。'
  expect(hintRules(settings)(sample)).toEqual([{ start: 2, end: 5 }])
  expect(hintRules({ ...settings, familiar: ['読む'] })(sample)).toEqual([])
})

it('日语助词和分离出的词尾保持原样，已收藏的单字词仍可提示', () => {
  const settings = {
    ...options,
    language: 'ja',
    level: 1,
    levels: new Map([
      ['は', { level: 3, lemma: 'は' }],
      ['と', { level: 5, lemma: 'と' }],
      ['って', { level: 6, lemma: 'る' }],
    ]),
  } as const
  expect(hintRules(settings)('私は猫と犬が好きです。')).toEqual([])
  const learned = newWord({ ...saved, term: '猫', lemma: '猫', sentence: '私は猫が好きです。' })
  expect(hintRules({ ...settings, words: [learned] })(learned.sentence)).toEqual([{ start: 2, end: 3 }])
})

it('短语中的动词单独出现时保留自己的学习状态', () => {
  const phrase = newWord({ ...saved, term: 'run for office', lemma: 'run' })
  const settings = { ...options, words: [phrase], level: 5 }
  expect(hintRules(settings)('I run fast.')).toEqual([])
  expect(hintRules(settings)(phrase.sentence)).toEqual([{ start: 2, end: 16 }])
})
it('同段落的重复词只提示一次，学习中的义项可优先出现', () => {
  const sample = 'Vulnerable people are vulnerable. I run for office.'
  const spans = hintRules({ ...options, words: [saved] })(sample)
  expect(spans.map(({ start, end }) => sample.slice(start, end))).toEqual(['Vulnerable', 'run'])
})
