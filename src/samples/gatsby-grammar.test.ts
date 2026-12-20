import { describe, expect, it } from 'vitest'
import { gatsbyTranslations } from './gatsby'
import { gatsbyGrammar } from './gatsby-grammar'

describe('《了不起的盖茨比》离线语法解析', () => {
  it('每个完整原句对应一条独立解析', () => {
    expect([...gatsbyGrammar.keys()]).toEqual(gatsbyTranslations.map(({ en }) => en))
    expect(new Set(gatsbyGrammar.values()).size).toBe(gatsbyTranslations.length)
  })

  it.each(gatsbyTranslations)('第 %# 句的中文解析引用本句原文', ({ en }) => {
    const note = gatsbyGrammar.get(en)
    if (!note) throw new Error(`缺少解析 ${en}`)
    const quotes = [...note.matchAll(/「([^」]+)」/gu)]
    expect(quotes.length).toBeGreaterThan(0)
    for (const [, quote] of quotes) expect(en).toContain(quote)
    expect(note).toMatch(/\p{Script=Han}/u)
  })
})
