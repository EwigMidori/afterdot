import { describe, expect, it } from 'vitest'
import { prideTranslations } from './pride'
import { prideGrammar } from './pride-grammar'

describe('《傲慢与偏见》样章的离线语法解析', () => {
  it('每句原文有一份独立解析', () => {
    expect(prideGrammar.size).toBe(prideTranslations.length)
    expect(new Set(prideGrammar.values()).size).toBe(prideTranslations.length)
  })

  it.each(prideTranslations)('解析引用对应原句 $en 的文字', ({ en }) => {
    const note = prideGrammar.get(en) ?? ''
    expect(note).toMatch(/\p{Script=Han}/u)
    const quotes = Array.from(note.matchAll(/「([^」]+)」/gu), ([, quote]) => quote)
    expect(quotes.length).toBeGreaterThan(0)
    for (const quote of quotes) expect(en).toContain(quote)
  })
})
