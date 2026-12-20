import type { LevelIndex } from './resources'

interface Span {
  start: number
  end: number
}

// ICU splits Japanese verb endings across several tokens. Accept a longer
// reading only when the packaged lexicon recognizes that exact inflection.
export function japaneseSpan(text: string, hit: number, word: Span, index: LevelIndex): Span {
  const from = Math.max(0, hit - 17)
  const limit = Math.min(text.length, hit + 18)
  let best = word
  for (let start = from; start <= word.start; start++) {
    if (!/[\p{Script=Han}\p{Script=Hiragana}]/u.test(text[start])) continue
    const max = Math.min(start + (index.maxLength?.(text.charCodeAt(start)) ?? 18), limit)
    for (let end = max; end >= word.end && end - start > best.end - best.start; end--) {
      const surface = text.slice(start, end)
      const found = index.get(surface)
      if (found && found.lemma.length > 1 && found.lemma !== surface && !/[、。！？\s]/.test(surface)) {
        best = { start, end }
        break
      }
    }
  }
  return best
}
