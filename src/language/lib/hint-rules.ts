import { isSentence, type Word } from '../../learning/schema'
import { type Language, normalizeTerm } from '../courses'
import { languageProfile } from '../profile'
import { type ReadingOptions, type ReadingWord, readingWords } from './reading-words'
import type { LevelIndex } from './resources'
import type { Candidate, Span } from './tokenize'

interface Options {
  language: Language
  level: number
  levels: LevelIndex
  familiar: readonly string[]
  words: readonly Word[]
  readings?: ReadingOptions
}
interface Knowledge {
  studying: Set<string>
  known: boolean
  learning: boolean
}

function* indexKnowledge(words: readonly Word[], levels: LevelIndex) {
  const knowledge = new Map<string, Knowledge>()
  let count = 0
  for (const word of words) {
    if (isSentence(word)) continue
    const explicit = normalizeTerm(word.lemma ?? '')
    for (const example of [word, ...(word.contexts ?? [])]) {
      if (example !== word && isSentence(example)) continue
      const term = normalizeTerm(example.term)
      const base = levels.get(term)?.lemma ?? term
      const lemma = term.includes(' ') && !explicit.includes(' ') ? base : explicit || base
      const sentence = normalizeTerm(example.sentence)
      for (const key of new Set([lemma, term, base])) {
        const entry = knowledge.get(key) ?? { studying: new Set<string>(), known: false, learning: false }
        if (word.status === 'known') entry.known = true
        else entry.studying.add(sentence)
        if (word.status === 'learning') entry.learning = true
        knowledge.set(key, entry)
      }
      count++
      if (count % 128 === 0) yield
    }
  }
  return knowledge
}

export function* prepareHintRules({ language, level, levels, familiar, words, readings }: Options) {
  const knowledge = yield* indexKnowledge(words, levels)
  const learned = new Set<string>()
  for (const [i, term] of familiar.entries()) {
    learned.add(term)
    if ((i + 1) % 1024 === 0) yield
  }
  const profile = languageProfile(language)
  const tokens = profile.hintTokens(levels, new Set(knowledge.keys()))
  const spacing = profile.hintSpacing
  const difficult = (term: string) => {
    const entry = levels.get(term)
    const lemma = entry?.lemma ?? term
    const history = knowledge.get(lemma)
    if (history?.learning) return true
    return !history?.known && !learned.has(lemma) && !!entry && entry.level <= 5 && entry.level > level
  }
  const rank = (candidate: Candidate, sentence: string) => {
    const { lemma, phrase } = candidate
    const history = knowledge.get(lemma)
    if (history?.studying.has(sentence)) return 4
    if (history?.known || learned.has(lemma)) return 0
    if (history?.studying.size) return 3
    if (candidate.level <= level) return 0
    if (!phrase && !profile.allowsHint(lemma)) return 0
    return phrase ? 2 : 1
  }
  return (paragraph: string, annotations?: ReadingWord[]) => {
    const marks: Span[] = []
    const seen = new Set<string>()
    let last = -Infinity
    for (const { start: index, end } of profile.sentences(paragraph)) {
      const segment = paragraph.slice(index, end)
      const sentence = normalizeTerm(segment)
      const parts = readings && annotations ? Array.from(profile.wordSegments(segment)) : undefined
      if (parts && readings && annotations) {
        annotations.push(...readingWords(segment, parts, index, readings, difficult))
      }
      const options = tokens(segment, parts)
        .map((term) => ({ term, rank: rank(term, sentence) }))
        .filter((item) => item.rank > 0)
      options.sort((a, b) => b.rank - a.rank || a.term.start - b.term.start || b.term.end - a.term.end)
      const chosen: Span[] = []
      for (const { term, rank } of options) {
        if (seen.has(term.lemma) && rank < 3) continue
        const start = term.start + index
        const end = term.end + index
        const margin = rank === 1 ? spacing : 0
        if (
          start < last + margin ||
          chosen.some((span) => start < span.end + margin && end + margin > span.start)
        )
          continue
        chosen.push({ start, end })
        seen.add(term.lemma)
      }
      if (chosen.length) {
        chosen.sort((a, b) => a.start - b.start)
        marks.push(...chosen)
        last = chosen[chosen.length - 1].end
      }
    }
    return marks
  }
}
