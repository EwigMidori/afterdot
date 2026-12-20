import { describe, expect, it } from 'vitest'
import { aliceTranslations } from './alice'
import aliceText from './alice.txt?raw'
import { aliceGrammar } from './alice-grammar'

describe('《爱丽丝梦游仙境》离线语法解析', () => {
  it('每条原文都对应一条独立的中文解析，解析引用的英文与原句匹配', () => {
    expect(aliceGrammar.size).toBe(aliceTranslations.length)
    expect(new Set(aliceGrammar.values()).size).toBe(aliceGrammar.size)
    for (const { en } of aliceTranslations) {
      const note = aliceGrammar.get(en)
      if (!note) throw new Error(`缺少语法解析：${en}`)
      expect(note, en).toMatch(/\p{Script=Han}/u)
      const quotes = [...note.matchAll(/「([^」]+)」/gu)]
      expect(quotes.length, en).toBeGreaterThan(0)
      for (const [, phrase] of quotes) {
        expect(en, note).toContain(phrase)
      }
    }
  })

  it('按段落逐句查询可覆盖整篇原文，包括重复的下落描写', () => {
    for (const paragraph of aliceText.trim().split(/\r?\n\r?\n/u)) {
      let rest = paragraph.trim()
      while (rest) {
        const match = aliceTranslations.find(({ en }) => rest.startsWith(en))
        if (!match?.en) throw new Error(`样章缺少译文：${rest.slice(0, 40)}`)
        expect(aliceGrammar.get(match.en), match.en).toBeTruthy()
        rest = rest.slice(match.en.length).trimStart()
      }
    }
  })
})
