import { describe, expect, it } from 'vitest'
import { readTextBook } from '../../engine/text'
import { languageProfile } from '../../language/profile'
import { findDefinition } from '../../reader/lib/lookup'
import { samples } from '..'
import { englishEdition, japaneseEdition } from './edition'

const editions = [englishEdition, japaneseEdition]

describe('九時の海', () => {
  it.each([
    { edition: englishEdition, text: 'rinsing out', lemma: 'rinse out' },
    { edition: japaneseEdition, text: 'すすいでいた', lemma: 'すすぐ' },
  ])('离线查 $text 时，还原为 $lemma 并附上中文释义', ({ edition, text, lemma }) => {
    const sentence = edition.translations.find(({ en }) => en.includes(text))?.en
    if (!sentence) throw new Error(`样章缺少 ${text} 对应的例句`)
    expect(findDefinition({ kind: 'word', text, sentence })).toMatchObject({ lemma, meaning: '冲洗' })
  })

  it('每种语言的书架各有一个分册，共用中文译文', () => {
    for (const { book } of editions) {
      const shelf = samples.filter((sample) => sample.language === book.language)
      expect(shelf.filter((sample) => editions.some((edition) => edition.book.id === sample.id))).toEqual([
        book,
      ])
    }
    expect(englishEdition.translations.map((entry) => entry.zh)).toEqual(
      japaneseEdition.translations.map((entry) => entry.zh),
    )
  })

  it.each(editions)('$book.language 的分句均可离线查询且有学习表达', ({ book, translations }) => {
    const language = languageProfile(book.language)
    const sentences = book.text
      .split('\n\n')
      .flatMap((text) => Array.from(language.sentences(text), ({ start, end }) => text.slice(start, end)))
    expect(sentences).toEqual(translations.map((entry) => entry.en))
    for (const { en, zh, pairs } of translations) {
      expect(findDefinition({ kind: 'sentence', text: en, sentence: en }).entry?.zh, en).toBe(zh)
      expect(pairs.length).toBeGreaterThan(0)
    }
  })

  it.each(editions)('$book.language 目录可定位三章，正文无遗漏且每章都能由书内位置还原', async ({ book }) => {
    const parsed = await readTextBook(new File([book.text], `${book.id}.txt`))
    try {
      const toc = parsed.toc ?? []
      expect(toc).toHaveLength(3)
      expect(parsed.sections).toHaveLength(book.chapters)
      const rows: string[] = []
      for (const [index, section] of parsed.sections.entries()) {
        const entry = toc[index]
        expect(parsed.resolveHref(entry.href)?.index).toBe(index)
        expect(parsed.resolveCFI(section.cfi).index).toBe(index)
        const response = await fetch(await section.load())
        const html = await response.text()
        expect(html).toContain(`<h2>${entry.label}</h2>`)
        for (const match of html.matchAll(/<(p|h2)>([^<]+)<\/\1>/gu)) rows.push(match[2])
        section.unload()
      }
      expect(rows.join('\n\n')).toBe(book.text)
    } finally {
      parsed.destroy()
    }
  })
})
