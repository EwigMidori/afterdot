import { describe, expect, it } from 'vitest'
import { prideTranslations } from '../../samples/pride'
import { findDefinition } from './lookup'

describe('本地语境查询', () => {
  it('原文只截取实际用法，查词和句译采用同一词条和释义', () => {
    const { en } = prideTranslations[1]
    const item = findDefinition({ kind: 'word', text: 'on his first entering', sentence: en })
    expect(item.lemma).toBe("on one's first doing")
    expect(item.meaning).toBe('初次做某事时')
  })
  it('忽略换行与弯引号差异，匹配同一段中的确切含义', () => {
    const sentence =
      "In my younger and more vulnerable years my father gave me some advice that I've been turning over in my mind ever since."
    const result = findDefinition({
      text: 'Vulnerable',
      sentence: sentence.replace('years ', 'years\n'),
      kind: 'word',
    })
    expect(result.meaning).toBe('容易受外界影响')
    expect(result.entry?.zh).toContain('父亲')
  })
  it('未收录的句子与词语保持待补全', () => {
    const result = findDefinition({
      text: 'constructor',
      sentence: 'An unusual constructor.',
      kind: 'word',
    })
    expect(result.meaning).toBe('')
    expect(result.entry).toBeUndefined()
  })
  it('手动选取半句时仅查询选区，不擅自替换为整句', () => {
    const text = 'more vulnerable years'
    expect(findDefinition({ text, sentence: text, kind: 'sentence', selected: true }).entry).toBeUndefined()
  })
})
