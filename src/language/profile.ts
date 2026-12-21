import { z } from 'zod'
import { courses, type Language, languages, normalizeTerm } from './courses'
import { englishFunctionWords } from './lib/function-words'
import { japaneseSpan } from './lib/phrasing'
import type { LevelIndex } from './lib/resources'
import { englishTokens, type HintTokenizer, japaneseTokens, type Span } from './lib/tokenize'

interface Policy {
  speechLocale: string
  hintSpacing: number
  allowsHint: (lemma: string) => boolean
  functionWords?: ReadonlySet<string>
  spelling: RegExp
  continuesSentence?: (part: string, text: string, end: number) => boolean
  extendWord?: (text: string, hit: number, word: Span, levels: LevelIndex) => Span
  tokens: HintTokenizer
}
export interface LanguageProfile {
  readonly language: Language
  readonly levelLabels: readonly string[]
  readonly speechLocale: string
  readonly hintSpacing: number
  readonly functionWords?: ReadonlySet<string>
  allowsHint: (lemma: string) => boolean
  normalizeTerm: (term: string) => string
  accepts: (term: string) => boolean
  assetPath: (key: string) => string
  wordAt: (text: string, hit: number, levels?: LevelIndex) => Span | undefined
  sentenceAt: (text: string, offset: number) => Span
  sentences: (text: string) => Iterable<Span>
  matchingTerms: (sentence: string, terms: readonly string[], levels?: LevelIndex) => string[]
  wordSegments: (text: string) => Intl.Segments
  hintTokens: (levels: LevelIndex, saved: ReadonlySet<string>) => ReturnType<HintTokenizer>
}
function makeProfile(language: Language, policy: Policy): LanguageProfile {
  const sentenceSegmenter = new Intl.Segmenter(language, { granularity: 'sentence' })
  const wordSegmenter = new Intl.Segmenter(language, { granularity: 'word' })
  const familiar = z.string().min(1).max(72).regex(policy.spelling)
  function* sentences(text: string) {
    let start = 0
    for (const part of sentenceSegmenter.segment(text)) {
      const end = part.index + part.segment.length
      if (end < text.length && policy.continuesSentence?.(part.segment, text, end)) continue
      const raw = text.slice(start, end)
      yield { start: start + raw.length - raw.trimStart().length, end: start + raw.trimEnd().length }
      start = end
    }
  }
  return {
    language,
    levelLabels: courses[language].levels,
    speechLocale: policy.speechLocale,
    hintSpacing: policy.hintSpacing,
    functionWords: policy.functionWords,
    allowsHint: policy.allowsHint,
    normalizeTerm,
    accepts: (term) => familiar.safeParse(term).success,
    assetPath: (key) => `dicts/${language}/${key}.dat`,
    sentenceAt(text, offset) {
      for (const span of sentences(text)) {
        if (offset < span.end) return span
      }
      return { start: 0, end: text.length }
    },
    sentences,
    matchingTerms(text, terms, levels) {
      if (!terms.length) return []
      const sentence = normalizeTerm(text)
      const starts = new Set<number>()
      const ends = new Set<number>()
      for (const part of wordSegmenter.segment(sentence)) {
        if (!part.isWordLike) continue
        starts.add(part.index)
        ends.add(part.index + part.segment.length)
      }
      const lemmas = levels
        ? new Set(
            policy
              .tokens({ language, levels, saved: new Set(), wordSegmenter })(sentence)
              .map((candidate) => candidate.lemma),
          )
        : new Set<string>()
      const result = new Set<string>()
      for (const term of terms) {
        const normalized = normalizeTerm(term)
        if (!normalized || result.has(normalized)) continue
        if (lemmas.has(normalized)) result.add(normalized)
        else
          for (let i = sentence.indexOf(normalized); i !== -1; i = sentence.indexOf(normalized, i + 1)) {
            if (starts.has(i) && ends.has(i + normalized.length)) {
              result.add(normalized)
              break
            }
          }
      }
      return Array.from(result)
    },
    wordAt(text, hit, levels) {
      const token = wordSegmenter.segment(text).containing(hit)
      if (!token?.isWordLike) return
      const span = { start: token.index, end: token.index + token.segment.length }
      return levels && policy.extendWord ? policy.extendWord(text, hit, span, levels) : span
    },
    wordSegments: (text) => wordSegmenter.segment(text),
    hintTokens: (levels, saved) => policy.tokens({ language, levels, saved, wordSegmenter }),
  }
}

const registry = {
  en: makeProfile('en', {
    speechLocale: 'en-US',
    hintSpacing: 42,
    allowsHint: (lemma) => lemma.length >= 4,
    functionWords: englishFunctionWords,
    spelling: /^\p{Script=Latin}[\p{Script=Latin}\p{Mark} .'-]*$/u,
    continuesSentence(part, text, end) {
      if (/\b(?:Dr|Mr|Mrs|Ms|Prof|Sr|Jr|St|Rev|Capt|Gen|Col)\.$/i.test(part.trimEnd())) return true
      // Intl.Segmenter breaks before a dialogue tag after a quoted question or exclamation.
      if (!/[!?][”’"'][^\S\r\n]*$/u.test(part)) return false
      return /^(?:(?:he|she|they|we|you|it|I)\s+)?(?:asked|cried|said|replied|answered|whispered|shouted|thought|murmured|exclaimed)\b/u.test(
        text.slice(end, end + 24),
      )
    },
    tokens: englishTokens,
  }),
  ja: makeProfile('ja', {
    speechLocale: 'ja-JP',
    hintSpacing: 17,
    // Avoid giving grammatical particles and detached inflection fragments
    // an exam tier from a rarer word with the same kana spelling.
    allowsHint: (lemma) => lemma.length >= 2 && (lemma.length >= 4 || !/^\p{Script=Hiragana}+$/u.test(lemma)),
    spelling: /^[\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Han}々ー・\p{Mark} ]+$/u,
    extendWord: japaneseSpan,
    tokens: japaneseTokens,
  }),
} satisfies Record<Language, LanguageProfile>

export function languageProfile(language: string): LanguageProfile {
  return registry[languages.parse(language)]
}
