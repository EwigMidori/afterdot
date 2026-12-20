import type { Language } from '../language/courses'
import { explanationLanguage } from '../language/pairs'
import { aliceTranslations, aliceWords } from './alice'
import alice from './alice.txt?raw'
import { gatsbyTranslations, gatsbyWords } from './gatsby'
import gatsby from './gatsby.txt?raw'
import { prideTranslations, prideWords } from './pride'
import pride from './pride.txt?raw'
import { englishEdition, japaneseEdition } from './sea/edition'
import type { SampleTranslation } from './translation'

interface Sample {
  id: string
  title: string
  author: string
  text: string
  language: Language
  chapters?: number
}

export const samples: Sample[] = [
  // https://www.gutenberg.org/ebooks/64317
  {
    id: 'gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    text: gatsby.trim(),
    language: 'en',
  },
  englishEdition.book,
  // https://www.gutenberg.org/ebooks/11
  {
    id: 'alice',
    title: 'Alice’s Adventures in Wonderland',
    author: 'Lewis Carroll',
    text: alice.trim(),
    language: 'en',
  },
  // https://www.gutenberg.org/ebooks/1342
  { id: 'pride', title: 'Pride and Prejudice', author: 'Jane Austen', text: pride.trim(), language: 'en' },
  japaneseEdition.book,
]

const toEnglish = explanationLanguage() === 'en'
export const translations: SampleTranslation[] = toEnglish
  ? japaneseEdition.translations
  : [
      ...gatsbyTranslations,
      ...aliceTranslations,
      ...prideTranslations,
      ...englishEdition.translations,
      ...japaneseEdition.translations,
    ]

export const dictionary: Record<string, string> = toEnglish
  ? {}
  : {
      ...gatsbyWords,
      ...aliceWords,
      ...prideWords,
    }
