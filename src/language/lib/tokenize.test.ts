import { describe, expect, it } from 'vitest'
import { phraseTiers, separablePhrases } from './multiword'
import type { LevelIndex, WordLevel } from './resources'
import { type Candidate, englishTokens, findPhraseAt, japaneseTokens } from './tokenize'

const enLevels = new Map<string, WordLevel>([
  ['make', { lemma: 'make', level: 1 }],
  ['made', { lemma: 'make', level: 1 }],
  ['look', { lemma: 'look', level: 1 }],
  ['looking', { lemma: 'look', level: 1 }],
  ['looked', { lemma: 'look', level: 1 }],
  ['come', { lemma: 'come', level: 1 }],
  ['came', { lemma: 'come', level: 1 }],
  ['take', { lemma: 'take', level: 1 }],
  ['took', { lemma: 'take', level: 1 }],
  ['lose', { lemma: 'lose', level: 1 }],
  ['lost', { lemma: 'lose', level: 1 }],
  ['catch', { lemma: 'catch', level: 1 }],
  ['caught', { lemma: 'catch', level: 1 }],
  ['pay', { lemma: 'pay', level: 1 }],
  ['paid', { lemma: 'pay', level: 1 }],
  ['keep', { lemma: 'keep', level: 1 }],
  ['kept', { lemma: 'keep', level: 1 }],
  ['change', { lemma: 'change', level: 1 }],
  ['changed', { lemma: 'change', level: 1 }],
  ['figure', { lemma: 'figure', level: 1 }],
  ['figured', { lemma: 'figure', level: 1 }],
  ['pick', { lemma: 'pick', level: 1 }],
  ['picked', { lemma: 'pick', level: 1 }],
  ['turn', { lemma: 'turn', level: 1 }],
  ['turned', { lemma: 'turn', level: 1 }],
  ['put', { lemma: 'put', level: 1 }],
  ['they', { lemma: 'they', level: 1 }],
  ['them', { lemma: 'them', level: 1 }],
])

const enIndex: LevelIndex = {
  get: (term) => enLevels.get(term),
}

const jaIndex: LevelIndex = {
  get: () => undefined,
}

function phrases(
  language: 'en' | 'ja',
  sentence: string,
  levels: LevelIndex = language === 'en' ? enIndex : jaIndex,
): Candidate[] {
  const wordSegmenter = new Intl.Segmenter(language, { granularity: 'word' })
  const tokens = language === 'en' ? englishTokens : japaneseTokens
  return tokens({ language, levels, saved: new Set(), wordSegmenter })(sentence).filter(
    (candidate) => candidate.phrase,
  )
}

function phraseSpans(language: 'en' | 'ja', sentence: string, levels?: LevelIndex) {
  return phrases(language, sentence, levels).map((candidate) => ({
    surface: sentence.slice(candidate.start, candidate.end),
    lemma: candidate.lemma,
  }))
}

describe('多词表与可拆分短语配置', () => {
  it('英语和日语固定搭配表达到约定规模', () => {
    expect(phraseTiers('en').size).toBeGreaterThanOrEqual(200)
    expect(phraseTiers('ja').size).toBeGreaterThanOrEqual(100)
  })

  it('可拆分短语动词仅包含显式登记的搭配', () => {
    const separables = new Set(separablePhrases('en').map((rule) => rule.phrase))
    for (const phrase of ['look up', 'turn off', 'put off', 'figure out', 'pick up', 'take into account']) {
      expect(separables.has(phrase), phrase).toBe(true)
    }
    expect(phraseTiers('en').size).toBeGreaterThanOrEqual(separablePhrases('en').length)
    for (const rule of separablePhrases('en')) {
      expect(phraseTiers('en').has(rule.phrase), rule.phrase).toBe(true)
    }
    expect(separables.has('look forward to')).toBe(false)
    expect(separables.has('get rid of')).toBe(false)
  })
})

describe('英语固定搭配识别', () => {
  it.each([
    ['She made up her mind.', 'made up her mind', "make up one's mind"],
    ['They changed their minds.', 'changed their minds', "change one's mind"],
    ['He took his time.', 'took his time', "take one's time"],
    ['I lost my temper.', 'lost my temper', "lose one's temper"],
    ['She caught her eye.', 'caught her eye', "catch one's eye"],
    ['He kept his word.', 'kept his word', "keep one's word"],
    ['I am looking forward to it.', 'looking forward to', 'look forward to'],
    ['We came across a letter.', 'came across', 'come across'],
    ['He paid close attention to it.', 'paid close attention to', 'pay close attention to'],
  ])('还原 %s 中的物主代词槽位与首词词元', (sentence, surface, lemma) => {
    expect(phraseSpans('en', sentence)).toContainEqual({ surface, lemma })
  })

  it.each([
    ['Please look it up.', 'look it up', 'look up'],
    ['She turned the light off.', 'turned the light off', 'turn off'],
    ['They put him off.', 'put him off', 'put off'],
    ['I figured it out.', 'figured it out', 'figure out'],
    ['We picked them up.', 'picked them up', 'pick up'],
    ['Take everything into account.', 'Take everything into account', 'take into account'],
  ])('仅对可拆分短语匹配 %s 中的中插宾语', (sentence, surface, lemma) => {
    expect(phraseSpans('en', sentence)).toContainEqual({ surface, lemma })
  })

  it('远距离或含连词的词不会误配为可拆分短语', () => {
    const spans = phraseSpans('en', 'He looked at the picture up on the wall.')
    expect(spans.some((span) => span.lemma === 'look up')).toBe(false)
    const second = phraseSpans('en', 'He turned and the light went off.')
    expect(second.some((span) => span.lemma === 'turn off')).toBe(false)
  })

  it('为定义卡片找出覆盖所点单词的固定搭配范围', () => {
    expect(findPhraseAt('en', 'She made up her mind.', 'her')).toEqual({
      start: 4,
      end: 20,
      phrase: "make up one's mind",
    })
    expect(findPhraseAt('en', 'She disliked the arrangement at once.', 'the arrangement')).toBeUndefined()
  })
})

describe('日语固定搭配识别与活用还原', () => {
  it.each([
    ['彼は気がつかなかった。', '気がつかなかった', '気がつく'],
    ['彼は気がついた。', '気がついた', '気がつく'],
    ['彼女は気をつけていた。', '気をつけていた', '気をつける'],
    ['会議に間に合いませんでした。', '間に合いませんでした', '間に合う'],
    ['にもかかわらず、彼は来た。', 'にもかかわらず', 'にもかかわらず'],
    ['わけにはいかなかった。', 'わけにはいかなかった', 'わけにはいかない'],
    ['ざるを得なかった。', 'ざるを得なかった', 'ざるを得ない'],
    ['旅行に行くことにした。', 'ことにした', 'ことにする'],
    ['彼はそれを気にした。', '気にした', '気にする'],
    ['そうというわけだった。', 'というわけだった', 'というわけだ'],
  ])('识别 %s 中的固定搭配完整范围', (sentence, surface, lemma) => {
    expect(phraseSpans('ja', sentence)).toContainEqual({ surface, lemma })
  })

  it('日语定义卡片也能定位活用短语中的目标词', () => {
    expect(findPhraseAt('ja', '彼は気がつかなかった。', '気')).toEqual({
      start: 2,
      end: 10,
      phrase: '気がつく',
    })
  })
})
