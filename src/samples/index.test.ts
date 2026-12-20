import { describe, expect, it } from 'vitest'
import { dictionary, samples, translations } from './index'
import { prideTranslations } from './pride'

function expectAligned(text: string, fragments: string[]) {
  let end = 0
  for (const part of [...fragments].sort((a, b) => text.indexOf(a) - text.indexOf(b))) {
    expect(part.trim()).toBeTruthy()
    const index = text.indexOf(part)
    expect(index, part).toBeGreaterThanOrEqual(end)
    expect(text.lastIndexOf(part), part).toBe(index)
    end = index + part.length
  }
}

describe('试读样章', () => {
  it.each(samples)('$id 每段都能在离线句译中找到', ({ text }) => {
    for (const paragraph of text.split(/\r?\n\r?\n/u)) {
      let remaining = paragraph.trim()
      while (remaining) {
        const found = translations.find(({ en }) => remaining.startsWith(en))
        if (!found?.en) throw new Error(`未覆盖的原文片段 ${remaining.slice(0, 50)}`)
        remaining = remaining.slice(found.en.length).trimStart()
      }
    }
  })

  it('英日原文和中文译文的高亮片段能在对应句中精确定位', () => {
    for (const { en, zh, pairs } of translations) {
      expect(
        samples.some(({ text }) => text.includes(en)),
        en,
      ).toBe(true)
      expectAligned(
        en,
        pairs.map(([source]) => source),
      )
      expectAligned(
        zh,
        pairs.map(([, target]) => target),
      )
      for (const [source, target, lemma = source, gloss = target] of pairs) {
        expect(lemma.trim()).toBeTruthy()
        expect(gloss.trim()).toBeTruthy()
      }
    }
  })

  it('傲慢与偏见的叙事片段提炼成可复用的句式和单词', () => {
    const sentence = prideTranslations.find(({ en }) => en.startsWith('However little known'))
    expect(sentence?.pairs.map(([source, , lemma = source]) => lemma)).toEqual([
      "on one's first doing",
      "be fixed in one's mind",
      'rightful',
    ])
  })

  it('保留完整的长习语，省略例句中的具体人名', () => {
    const line = prideTranslations.find(({ en }) => en.includes('my little Lizzy'))
    expect(line?.pairs.map(([source, , lemma = source]) => lemma)).toContain(
      'throw in a good word for someone',
    )
  })

  it('离线词条对应书中原词形', () => {
    const text = samples.map(({ text }) => text.toLowerCase()).join(' ')
    for (const [word, meaning] of Object.entries(dictionary)) {
      expect(text).toContain(word)
      expect(meaning.trim()).toBeTruthy()
    }
  })
})
