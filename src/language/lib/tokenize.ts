import { type Language, normalizeTerm } from '../courses'
import { phraseTiers } from './multiword'
import type { LevelIndex } from './resources'
import { latin } from './word-pattern'

export interface Span {
  start: number
  end: number
}
export interface Candidate extends Span {
  lemma: string
  level: number
  phrase: boolean
}

interface Options {
  language: Language
  levels: LevelIndex
  saved: ReadonlySet<string>
  wordSegmenter: Intl.Segmenter
}
export type HintTokenizer = (
  options: Options,
) => (sentence: string, segments?: readonly Intl.SegmentData[]) => Candidate[]

function identifyCandidate({ levels, saved }: Options, phrases: ReadonlyMap<string, number>) {
  return (term: string, span: Span, isPhrase = false): Candidate | undefined => {
    const found = levels.get(term)
    const tier = phrases.get(term)
    const lemma = found?.lemma ?? term
    if (!found && !tier && !saved.has(term) && !saved.has(lemma)) return
    return { ...span, lemma, level: found?.level ?? tier ?? 0, phrase: isPhrase || tier !== undefined }
  }
}
export const englishTokens: HintTokenizer = (options) => {
  const phrases = phraseTiers(options.language)
  const identify = identifyCandidate(options, phrases)
  const starts = new Set<string>()
  for (const source of [phrases.keys(), options.saved]) {
    for (const term of source) {
      const space = term.indexOf(' ')
      if (space > 0) starts.add(term.slice(0, space))
    }
  }
  const shared = options.levels.beginsPhrase
  return (sentence: string) => {
    const parts = Array.from(sentence.matchAll(latin), (match) => ({
      term: normalizeTerm(match[0]),
      start: match.index,
      end: match.index + match[0].length,
    }))
    const candidates: Candidate[] = []
    for (const [i, first] of parts.entries()) {
      const single = identify(first.term, first)
      if (single) candidates.push(single)
      let raw = first.term
      let base = single?.lemma ?? first.term
      if (shared && !starts.has(raw) && !starts.has(base) && !shared(raw) && !shared(base)) continue
      for (let j = i + 1; j < Math.min(parts.length, i + 7); j++) {
        const next = parts[j]
        if (!/^\s+$/u.test(sentence.slice(parts[j - 1].end, next.start))) break
        raw += ` ${next.term}`
        base += ` ${next.term}`
        const span = { start: first.start, end: next.end }
        const match = identify(raw, span, true) ?? (base !== raw ? identify(base, span, true) : undefined)
        if (match) candidates.push(match)
      }
    }
    return candidates
  }
}
export const japaneseTokens: HintTokenizer = (options) => {
  const phrases = phraseTiers(options.language)
  const identify = identifyCandidate(options, phrases)
  const customLengths = new Map<number, number>()
  for (const source of [phrases.keys(), options.saved]) {
    for (const term of source) {
      const code = term.charCodeAt(0)
      customLengths.set(code, Math.max(customLengths.get(code) ?? 0, Math.min(72, term.length)))
    }
  }
  const words = options.wordSegmenter
  const limit = (code: number) =>
    Math.max(customLengths.get(code) ?? 0, options.levels.maxLength?.(code) ?? 18)
  return (sentence, segments) =>
    japaneseMatches(sentence, segments ?? words.segment(sentence), limit, identify)
}

// The hint lexicon includes saved phrases, the reading lexicon includes ungraded
// headwords. Share ICU boundaries but let each dictionary consume its own spans.
export function japaneseMatches<T>(
  sentence: string,
  segments: Iterable<Intl.SegmentData>,
  maxLength: (code: number) => number,
  identify: (term: string, span: Span) => T | undefined,
) {
  const candidates: T[] = []
  let consumed = 0
  for (const part of segments) {
    const start = part.index
    if (!part.isWordLike || start < consumed) continue
    const code = sentence.charCodeAt(start)
    const length = maxLength(code)
    const limit = Math.min(sentence.length, start + length)
    const min = start + part.segment.length
    for (let end = limit; end >= min; end--) {
      const term = sentence.slice(start, end)
      // In 今日は晴れ the は is a particle. Use the same boundary for
      // furigana and hints so the inline gloss doesn't say “hello”.
      if (
        (term === '今日は' || term === '今晩は') &&
        end < sentence.length &&
        !/[。！？、\s」]/u.test(sentence[end])
      )
        continue
      const match = identify(term, { start, end })
      if (!match) continue
      // Only join ICU tokens when a dictionary form, compound or saved
      // expression covers the complete surface, including any verb ending.
      candidates.push(match)
      consumed = end
      break
    }
  }
  return candidates
}
