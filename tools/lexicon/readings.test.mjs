import { expect, it } from 'vitest'
import { alignReading, readingColumns } from './readings.mjs'

it('uses only ruby matching the chosen sound and falls back to unique kana anchors', () => {
  const alternatives = [[['大','だい'],['人','にん']],[['大人','おとな']]]
  expect(alignReading('大人','おとな',alternatives)).toEqual([[0,2,'おとな']])
  expect(alignReading('食べ物','たべもの')).toEqual([[0,1,'た'],[2,1,'もの']])
  expect(alignReading('出し渋る','だししぶる')).toBeUndefined()
  expect(alignReading('出し渋る','だししぶる',[[['出','だ'],['渋','しぶ']]])).toEqual([[0,1,'だ'],[2,1,'しぶ']])
  expect(alignReading('食べ物','たもの')).toBeUndefined()
  expect(alignReading('𠮟る','しかる')).toEqual([[0,2,'しか']])
})

it('rejects changed stems and handles irregular compound verbs', () => {
  const words=['別の語','頭に来た','頭に来ない']
  const aliases=new Map(words.map(word=>[word,'頭に来る']))
  const rows=new Map([['頭に来る',['あたまにくる']]])
  const result=readingColumns(words,rows,aliases,new Map())
  expect(result.forms).toBe('頭に来た\n頭に来ない\n')
  expect(result.readings).toBe('0,1,あたま 2,1,き\n0,1,あたま 2,1,こ\n')
})
