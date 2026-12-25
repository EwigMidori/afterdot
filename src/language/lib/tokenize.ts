import { type Language, normalizeTerm } from '../courses'
import { phraseTiers, type SeparablePhrase, separablePhrases } from './multiword'
import { englishLemmaCandidates, englishPossessiveKeys, isSeparableFiller } from './phrase-match'
import { japaneseBaseCandidates } from './phrasing'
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
  const separablesByHead = new Map<string, SeparablePhrase[]>()
  for (const rule of separablePhrases(options.language)) {
    const list = separablesByHead.get(rule.head) ?? []
    list.push(rule)
    separablesByHead.set(rule.head, list)
  }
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
      const rawStart = first.term
      const lemmaStarts = single
        ? [single.lemma]
        : Array.from(new Set([rawStart, ...englishLemmaCandidates(rawStart)]))
      if (
        shared &&
        !starts.has(rawStart) &&
        !shared(rawStart) &&
        !lemmaStarts.some((lemma) => starts.has(lemma) || shared(lemma))
      )
        continue

      const rawTokens = [rawStart]
      const baseLists = lemmaStarts.filter((lemma) => lemma !== rawStart).map((lemma) => [lemma])
      for (let j = i + 1; j < Math.min(parts.length, i + 7); j++) {
        const next = parts[j]
        if (!/^\s+$/u.test(sentence.slice(parts[j - 1].end, next.start))) break
        rawTokens.push(next.term)
        for (const list of baseLists) list.push(next.term)
        const span = { start: first.start, end: next.end }
        const keys: string[] = []
        const addKey = (key: string) => {
          if (!keys.includes(key)) keys.push(key)
        }
        addKey(rawTokens.join(' '))
        for (const list of baseLists) addKey(list.join(' '))
        for (const list of [rawTokens, ...baseLists]) {
          for (const key of englishPossessiveKeys(list)) addKey(key)
        }
        for (const key of keys) {
          const match = identify(key, span, true)
          if (!match) continue
          candidates.push(match)
          break
        }
      }

      // Separable phrasal verbs only allow the explicit list's object slot
      // (pronoun or determiner + noun), keeping distant words apart.
      const headKeys = new Set([rawStart, ...lemmaStarts])
      for (const head of headKeys) {
        const rules = separablesByHead.get(head)
        if (!rules) continue
        for (const rule of rules) {
          for (let fillerLength = 1; fillerLength <= 3; fillerLength++) {
            const tailStart = i + 1 + fillerLength
            const tailEnd = tailStart + rule.tailTokens.length
            if (tailEnd > parts.length) continue
            let adjacent = true
            for (let k = i + 1; k < tailEnd; k++) {
              if (!/^\s+$/u.test(sentence.slice(parts[k - 1].end, parts[k].start))) {
                adjacent = false
                break
              }
            }
            if (!adjacent) continue
            const filler = parts.slice(i + 1, tailStart).map((part) => part.term)
            if (!isSeparableFiller(filler)) continue
            if (!rule.tailTokens.every((token, index) => parts[tailStart + index].term === token)) continue
            const span = { start: first.start, end: parts[tailEnd - 1].end }
            const match = identify(rule.phrase, span, true)
            if (match) candidates.push(match)
            break
          }
        }
      }
    }
    return candidates
  }
}
export interface PhraseMatch {
  start: number
  end: number
  phrase: string
}

function termRanges(sentence: string, term: string, language: Language): Span[] {
  const haystack = language === 'en' ? sentence.toLowerCase().replace(/[‘’]/g, "'") : sentence
  const normalized = language === 'en' ? normalizeTerm(term) : term.trim()
  if (!normalized) return []
  const parts = normalized.split(/\s+/).filter(Boolean)
  if (!parts.length) return []
  const escaped = parts.map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const ranges: Span[] = []
  for (const match of haystack.matchAll(new RegExp(escaped.join('\\s+'), 'gu'))) {
    const start = match.index
    const end = start + match[0].length
    if (language === 'en') {
      if (start > 0 && /[\p{Script=Latin}\p{Mark}]/u.test(haystack[start - 1])) continue
      if (end < haystack.length && /[\p{Script=Latin}\p{Mark}]/u.test(haystack[end])) continue
    }
    ranges.push({ start, end })
  }
  return ranges
}

// Find a fixed phrase span in the sentence that covers the looked-up word.
// Used by the definition card to offer a one-tap switch to the full phrase.
export function findPhraseAt(language: Language, sentence: string, term: string): PhraseMatch | undefined {
  const index: LevelIndex = { get: () => undefined }
  const empty = new Set<string>()
  const wordSegmenter = new Intl.Segmenter(language, { granularity: 'word' })
  const tokens = language === 'en' ? englishTokens : japaneseTokens
  const ranges = termRanges(sentence, term, language)
  if (!ranges.length) return
  const token = tokens({ language, levels: index, saved: empty, wordSegmenter })
  const normalizedTerm = normalizeTerm(term)
  const hits = token(sentence)
    .filter((candidate) => candidate.phrase)
    .filter((candidate) => normalizeTerm(candidate.lemma) !== normalizedTerm)
    .filter((candidate) => ranges.some((range) => candidate.start < range.end && range.start < candidate.end))
    .sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start)
  const hit = hits[0]
  if (hit) return { start: hit.start, end: hit.end, phrase: hit.lemma }
}

export const japaneseTokens: HintTokenizer = (options) => {
  const phrases = phraseTiers(options.language)
  const identify = identifyCandidate(options, phrases)
  const customLengths = new Map<number, number>()
  const phraseStarts = new Set<string>()
  for (const source of [phrases.keys(), options.saved]) {
    for (const term of source) {
      const code = term.charCodeAt(0)
      customLengths.set(code, Math.max(customLengths.get(code) ?? 0, Math.min(72, term.length + 10)))
      phraseStarts.add(term[0])
    }
  }
  const resolve = (term: string, span: Span): Candidate | undefined => {
    const exact = identify(term, span)
    if (exact) return exact
    if (!phraseStarts.has(term[0])) return
    for (const base of japaneseBaseCandidates(term)) {
      if (!phrases.has(base) && !options.saved.has(base)) continue
      const match = identify(base, span)
      if (match) return match
    }
  }
  const words = options.wordSegmenter
  const limit = (code: number) =>
    Math.max(customLengths.get(code) ?? 0, options.levels.maxLength?.(code) ?? 18)
  return (sentence, segments) =>
    japaneseMatches(sentence, segments ?? words.segment(sentence), limit, resolve)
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
