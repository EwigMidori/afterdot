// @vitest-environment jsdom
import { fromRange } from 'foliate-js/epubcfi.js'
import { afterEach, expect, it, vi } from 'vitest'
import { newWord, toggleKnown } from '../../learning/word'
import { attachHints } from '../hints'
import { prepareHintRules } from './hint-rules'
import type { InlineMarks } from './inline-marks'
import type { ReadingIndex } from './packed-readings'
import type { ReadingWord } from './reading-words'

const entries = new Map(
  Object.entries({
    東京: 'とうきょう',
    学校: 'がっこう',
    読んだ: 'よ',
    笑: 'わらい',
    箸: 'はし',
    見上げた: 'みあ',
  }),
)
const index: ReadingIndex = {
  maxLength: () => 6,
  get(term) {
    const kana = entries.get(term)
    const end = term.match(/^\p{Script=Han}+/u)?.[0].length
    if (kana && end) return [{ start: 0, end, kana }]
  },
}
const levels = new Map([
  ['学校', { lemma: '学校', level: 1 }],
  ['読んだ', { lemma: '読む', level: 4 }],
  ['箸', { lemma: '箸', level: 4 }],
  ['見上げた', { lemma: '見上げる', level: 6 }],
])
function saved(term: string) {
  return newWord({ term, id: term, meaning: '释义', sentence: '例文', translation: '', bookTitle: '本' })
}

it('每次注音独立于同段去重和提示间距，学习中的词可跨等级及活用', () => {
  const options = {
    language: 'ja',
    level: 2,
    levels,
    familiar: [],
    words: [],
    readings: { index, mode: 'difficult' },
  } as const
  const sentence = '箸。箸。東京。学校。読んだ。見上げた。笑った。'
  function notes(
    words: ReturnType<typeof saved>[] = [],
    familiar: string[] = [],
    mode: 'all' | 'difficult' = 'difficult',
  ) {
    const rules = prepareHintRules({ ...options, words, familiar, readings: { index, mode } })
    let step = rules.next()
    while (!step.done) step = rules.next()
    const readings: ReadingWord[] = []
    step.value(sentence, readings)
    return readings.map((p) => sentence.slice(p.start, p.end))
  }
  expect(notes()).toEqual(['箸', '箸', '読んだ'])
  const pending = newWord({ ...saved('東京'), meaning: '' })
  expect(pending.status).toBe('pending')
  expect(notes([pending], ['箸', '読む'])).toEqual([])
  expect(notes([pending, saved('東京')], ['箸', '読む'])).toEqual(['東京'])
  expect(notes([toggleKnown(saved('箸'))], ['読む'])).toEqual([])
  expect(notes([saved('見上げる'), saved('東京'), saved('学校')], ['箸', '読む'])).toEqual([
    '東京',
    '学校',
    '見上げた',
  ])
  expect(notes([], ['読む'], 'all')).toEqual(['箸', '箸', '東京', '学校', '読んだ', '見上げた'])
})

afterEach(() => document.body.replaceChildren())

it('今日作为话题时注音和行间释义都排除助词，独立问候保留完整词形', () => {
  const terms = new Map([
    ['今日', 'きょう'],
    ['今日は', 'こんにち'],
  ])
  const rules = prepareHintRules({
    language: 'ja',
    level: 1,
    levels: new Map(Array.from(terms.keys(), (lemma) => [lemma, { lemma, level: 3 }])),
    familiar: [],
    words: [],
    readings: {
      mode: 'all',
      index: {
        maxLength: () => 3,
        get(term) {
          const kana = terms.get(term)
          if (kana) return [{ start: 0, end: 2, kana }]
        },
      },
    },
  })
  let step = rules.next()
  while (!step.done) step = rules.next()
  for (const [sentence, expected] of [
    ['今日は晴れです。', '今日'],
    ['今日は！', '今日は'],
  ]) {
    const notes: ReadingWord[] = []
    const hints = step.value(sentence, notes)
    expect(hints).toEqual([{ start: 0, end: expected.length }])
    expect(notes[0].parts[0].kana).toBe(terms.get(expected))
  }
})

it('没有 CSS Highlights 仍可跨强调标签注音，保留原生 ruby、正文和 CFI', async () => {
  document.body.innerHTML = '<p>🌙<ruby>東<rt>ひがし</rt></ruby>京。<em>学</em>校。読んだ。</p>'
  const range = document.createRange()
  const text = document.querySelector('em')?.firstChild
  if (!text) throw new Error('缺少正文')
  range.setStart(text, 0)
  range.setEnd(text, 1)
  const before = fromRange(range)
  const html = document.body.innerHTML
  const publish = vi.fn<(marks: InlineMarks) => void>()
  const painter = attachHints(document, {
    prefs: { pure: false, level: 1, profile: 'ja', readings: { index, mode: 'all' }, publish },
    levels,
    words: [],
    familiar: [],
  })
  try {
    painter?.show(range)
    await vi.waitFor(() => expect(publish).toHaveBeenCalledOnce())
    const marks = publish.mock.calls[0][0]
    expect(marks.native.size).toBe(1)
    expect(marks.readings.map((m) => m.kana)).toEqual(['がっこう', 'よ'])
    expect(marks.readings[0].startContainer).toBe(text)
    expect(marks.readings[0].endOffset).toBe(1)
    expect(document.body.innerHTML).toBe(html)
    expect(fromRange(range)).toBe(before)
  } finally {
    painter?.dispose()
  }
})
