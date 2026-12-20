import type { Reading, ReadingIndex } from './packed-readings'
import { japaneseMatches, type Span } from './tokenize'

export interface ReadingOptions {
  mode: 'difficult' | 'all'
  index: ReadingIndex
}
export interface ReadingWord extends Span {
  parts: Reading[]
}

export function readingWords(
  sentence: string,
  segments: readonly Intl.SegmentData[],
  offset: number,
  { mode, index }: ReadingOptions,
  difficult: (term: string) => boolean,
) {
  const words = japaneseMatches(sentence, segments, index.maxLength, (term, span) => {
    const parts = index.get(term)
    if (!parts) return
    return { ...span, parts, term }
  })
  const results: ReadingWord[] = []
  for (const { start, end, parts, term } of words) {
    // ICU may separate 笑｜っ｜た. A noun reading for the isolated stem
    // is unsafe if the complete conjugation was absent from the package.
    if (
      /^\p{Script=Han}$/u.test(term) &&
      /^(?:っ|ん[だで]|い[たて]|ま[すしせ]|な[いか]|てい)/u.test(sentence.slice(end))
    )
      continue
    if (mode === 'difficult' && !difficult(term)) continue
    const base = offset + start
    results.push({
      start: base,
      end: offset + end,
      parts: parts.map((part) => ({
        start: base + part.start,
        end: base + part.end,
        kana: part.kana,
      })),
    })
  }
  return results
}
