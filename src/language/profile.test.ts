import { expect, it } from 'vitest'
import { languageProfile } from './profile'

it.each([
  '“Do not you want to know who has taken it?” cried his wife, impatiently.',
  '"Will it rain?" she asked.',
  '‘Hurry!’ whispered Dr. Smith.',
  '“Go!” he shouted.',
])('英文引语和紧随其后的说话人属于同一句 %s', (dialogue) => {
  const en = languageProfile('en')
  const text = `One moment. ${dialogue} We left.`
  const read = (index: number) => {
    const { start, end } = en.sentenceAt(text, index)
    return text.slice(start, end)
  }
  expect(read(text.search(/[?!]/u))).toBe(dialogue)
  expect(read(text.indexOf(' We left.') - 2)).toBe(dialogue)
  expect(read(text.indexOf('We left.'))).toBe('We left.')
})

it.each([
  ['“Now?”', 'She asked again.'],
  ['“Now?”', '“I suppose so.”'],
  ['Now?', 'he asked again.'],
  ['“Now?”', 'she turned to leave.'],
])('问句 %s 后的独立句 %s 保留原边界', (first, second) => {
  const text = `${first} ${second}`
  const spans = languageProfile('en').sentences(text)
  expect(Array.from(spans, ({ start, end }) => text.slice(start, end))).toEqual([first, second])
})

it('语言档案选择相应的分词、朗读、等级、文件路径，词法范围使用 UTF-16 偏移', () => {
  const en = languageProfile('en')
  const ja = languageProfile('ja')
  expect(en.levelLabels).toContain('六级')
  expect(ja.levelLabels).toEqual(['N5', 'N4', 'N3', 'N2', 'N1'])
  expect(en.speechLocale).toBe('en-US')
  expect(ja.speechLocale).toBe('ja-JP')
  expect(en.assetPath('levels')).toBe('dicts/en/levels.dat')
  expect(ja.assetPath('4')).toBe('dicts/ja/4.dat')
  const sample = '  Dr. Dean read. I waited.'
  const sentence = en.sentenceAt(sample, sample.indexOf('Dean'))
  expect(sample.slice(sentence.start, sentence.end)).toBe('Dr. Dean read.')
  expect(en.wordAt(sample, 0)).toBeUndefined()
  expect(en.wordAt(sample, 4)).toBeUndefined()
  expect(en.wordAt(sample, 88)).toBeUndefined()
  expect(en.wordAt('𠮷 read', 4)).toEqual({ start: 3, end: 7 })
  expect(en.normalizeTerm('  DON’T  ')).toBe("don't")
  expect(ja.normalizeTerm('  ｶﾀｶﾅ ')).toBe('カタカナ')
  expect(() => languageProfile('other')).toThrow()
})
it('句内熟词按完整词和原形去重，避免把短词误作长词的一部分', () => {
  const en = languageProfile('en')
  const ja = languageProfile('ja')
  const levels = new Map([
    ['ran', { lemma: 'run', level: 1 }],
    ['読んだ', { lemma: '読む', level: 2 }],
  ])
  expect(
    en.matchingTerms(
      'They ran counter to it.',
      ['the', 'he', 'run', 'Run', 'run counter to', 'it', 'unrelated'],
      levels,
    ),
  ).toEqual(['run', 'run counter to', 'it'])
  expect(en.matchingTerms('They run the place.', ['Place', 'the place', 'the', 'he'])).toEqual([
    'place',
    'the place',
    'the',
  ])
  expect(ja.matchingTerms('本を読んだ。', ['本', '読む', '勉強'], levels)).toEqual(['本', '読む'])
})
