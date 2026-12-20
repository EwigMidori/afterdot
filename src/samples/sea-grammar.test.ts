import { describe, expect, it } from 'vitest'
import { englishEdition, japaneseEdition } from './sea/edition'
import { seaGrammar } from './sea-grammar'

const books = [englishEdition, japaneseEdition]
describe('九時の海离线解析', () => {
  it('原文逐条可查，两种语言没有重复或失效的解析', () => {
    const sentences = books.flatMap(({ translations }) => translations.map((row) => row.en))
    expect(sentences).toHaveLength(170)
    expect(seaGrammar.size).toBe(sentences.length)
    expect(new Set(seaGrammar.keys())).toEqual(new Set(sentences))
    expect(new Set(seaGrammar.values()).size).toBe(sentences.length)
    expect(seaGrammar.has('The Sea at Nine')).toBe(false)
  })
  it.each(books)('$book.title 每条解析都引述本句原文，中文说明适合在词卡内阅读', ({ translations }) => {
    for (const { en, zh } of translations) {
      const note = seaGrammar.get(en)
      if (!note) throw new Error(`缺少解析 ${en}`)
      expect(note).not.toBe(zh)
      expect(note.length).toBeLessThanOrEqual(120)
      expect(note).toMatch(/\p{Script=Han}.+。$/u)
      const citations = Array.from(note.matchAll(/「([^「」]+)」/gu), (m) => m[1])
      expect(citations.length, en).toBeGreaterThan(0)
      for (const phrase of citations) expect(en, note).toContain(phrase)
    }
  })
})
