import type { Language } from '../../language/courses'
import { explanationLanguage } from '../../language/pairs'
import type { SamplePair } from '../translation'
import { late } from './late'
import { readings } from './readings'
import { table } from './table'
import { wrongSea } from './wrong-sea'

const chapters = [wrongSea, table, late]
const paragraphs = chapters.flatMap((chapter) => [[chapter.heading], ...chapter.paragraphs])
const edition = {
  en: { id: 'sea-at-nine', title: 'The Sea at Nine', separator: ' ' },
  ja: { id: 'kuji-no-umi', title: '九時の海', separator: '' },
}

// A sentence and its phrase alignments share the same source of truth in both editions.
function publish(language: Language) {
  const { id, title, separator } = edition[language]
  const index = language === 'en' ? 0 : 1
  const toEnglish = language === 'ja' && explanationLanguage() === 'en'
  const text = paragraphs
    .map((paragraph) => paragraph.map((sentence) => sentence[index]).join(separator))
    .join('\n\n')
  const translations = paragraphs.flat().map((sentence) => {
    const [english, japanese, zh, ...phrases] = sentence
    return {
      en: language === 'en' ? english : japanese,
      zh: toEnglish ? english : zh,
      pairs: phrases.map<SamplePair>((phrase) => {
        const [, , target, enLemma, jaLemma, gloss] = phrase
        if (toEnglish) {
          const lemma = jaLemma ?? phrase[1]
          return [phrase[1], phrase[0], lemma, enLemma ?? phrase[0], readings[lemma] ?? lemma]
        }
        return [phrase[index], target, language === 'en' ? enLemma : jaLemma, gloss]
      }),
    }
  })
  return { book: { id, title, author: 'Afterdot', language, chapters: chapters.length, text }, translations }
}

export const englishEdition = publish('en')
export const japaneseEdition = publish('ja')
