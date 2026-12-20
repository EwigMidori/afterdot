import { expect, it, vi } from 'vitest'
import { translations } from '..'
import { seaGrammar } from '../sea-grammar'
import { englishEdition, japaneseEdition } from './edition'

vi.mock('../../language/pairs', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../language/pairs')>()),
  explanationLanguage: () => 'en',
}))

it('九時の海每句都有英文译文、语法原文引述与带假名的词汇对齐', () => {
  expect(translations).toEqual(japaneseEdition.translations)
  expect(translations).toHaveLength(85)
  expect(seaGrammar.size).toBe(translations.length)
  for (const [i, { en: source, zh: target, pairs }] of translations.entries()) {
    expect(target).toBe(englishEdition.translations[i].en)
    const note = seaGrammar.get(source)
    expect(note).toMatch(/[A-Za-z]/)
    expect(source).toContain(note?.match(/「([^」]+)」/u)?.[1])
    expect(pairs.length).toBeGreaterThan(0)
    for (const [term, translation, lemma, gloss, reading] of pairs) {
      expect(source).toContain(term)
      expect(target).toContain(translation)
      expect(lemma).toBeTruthy()
      expect(gloss).toMatch(/[A-Za-z]/)
      expect(reading, lemma).toMatch(/^[\p{Script=Hiragana}\p{Script=Katakana}ー]+$/u)
    }
  }
  expect(translations[2].pairs).toContainEqual([
    'すすいでいた',
    'rinsing out',
    'すすぐ',
    'rinse out',
    'すすぐ',
  ])
})
