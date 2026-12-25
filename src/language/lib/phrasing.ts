import type { LevelIndex } from './resources'

interface Span {
  start: number
  end: number
}

const negativeRow: Readonly<Record<string, string>> = {
  わ: 'う',
  か: 'く',
  が: 'ぐ',
  さ: 'す',
  た: 'つ',
  な: 'ぬ',
  ば: 'ぶ',
  ま: 'む',
  ら: 'る',
}

const masuRow: Readonly<Record<string, string>> = {
  い: 'う',
  き: 'く',
  ぎ: 'ぐ',
  し: 'す',
  ち: 'つ',
  に: 'ぬ',
  び: 'ぶ',
  み: 'む',
  り: 'る',
}

const conditionalRow: Readonly<Record<string, string>> = {
  え: 'う',
  け: 'く',
  げ: 'ぐ',
  せ: 'す',
  て: 'つ',
  ね: 'ぬ',
  べ: 'ぶ',
  め: 'む',
  れ: 'る',
}

function addCandidate(out: string[], current: string, value: string) {
  if (!value || value === current || value.length < 2 || value.length > 72 || out.includes(value)) return
  out.push(value)
}

function fromNegativeStem(stem: string, out: string[], current: string) {
  if (!stem) return
  const last = stem.at(-1)
  if (last && negativeRow[last]) addCandidate(out, current, `${stem.slice(0, -1)}${negativeRow[last]}`)
  // する verbs use し before ない (気にしない -> 気にする).
  if (last === 'し') addCandidate(out, current, `${stem.slice(0, -1)}する`)
  addCandidate(out, current, `${stem}る`)
}

function fromMasuStem(stem: string, out: string[], current: string) {
  if (!stem) return
  const last = stem.at(-1)
  if (last && masuRow[last]) addCandidate(out, current, `${stem.slice(0, -1)}${masuRow[last]}`)
  if (last === 'し') addCandidate(out, current, `${stem.slice(0, -1)}する`)
  addCandidate(out, current, `${stem}る`)
}

function godanPast(stem: string, out: string[], current: string) {
  addCandidate(out, current, `${stem}う`)
  addCandidate(out, current, `${stem}つ`)
  addCandidate(out, current, `${stem}る`)
  if (stem === '行' || stem === 'い') addCandidate(out, current, `${stem}く`)
}

function expandJapanese(surface: string): string[] {
  const out: string[] = []
  const add = (value: string) => addCandidate(out, surface, value)
  const rest = (count: number) => surface.slice(0, -count)

  // Progressive/resultative and polite auxiliaries. Their dictionary form is
  // reached by stripping the auxiliary first, so stop here for this depth.
  if (surface.endsWith('ていました')) {
    add(`${rest(5)}て`)
    return out
  }
  if (surface.endsWith('ています')) {
    add(`${rest(4)}て`)
    return out
  }
  if (surface.endsWith('ていない')) {
    add(`${rest(4)}て`)
    return out
  }
  if (surface.endsWith('ていた')) {
    add(`${rest(3)}て`)
    return out
  }
  if (surface.endsWith('ている')) {
    add(`${rest(3)}て`)
    return out
  }
  if (surface.endsWith('でいました')) {
    add(`${rest(5)}で`)
    return out
  }
  if (surface.endsWith('でいます')) {
    add(`${rest(4)}で`)
    return out
  }
  if (surface.endsWith('でいた')) {
    add(`${rest(3)}で`)
    return out
  }
  if (surface.endsWith('でいる')) {
    add(`${rest(3)}で`)
    return out
  }
  if (surface.endsWith('ませんでした')) {
    fromMasuStem(rest(6), out, surface)
    return out
  }
  if (surface.endsWith('ません')) {
    fromMasuStem(rest(3), out, surface)
    return out
  }
  if (surface.endsWith('ました')) {
    fromMasuStem(rest(3), out, surface)
    return out
  }
  if (surface.endsWith('ます')) {
    fromMasuStem(rest(2), out, surface)
    return out
  }

  // Negative forms. Keeping these exclusive avoids spurious past/te guesses
  // from なかった being read as った.
  if (surface.endsWith('なかった')) {
    add(`${rest(4)}ない`)
    return out
  }
  if (surface.endsWith('ないで') || surface.endsWith('なくて')) {
    add(`${rest(3)}ない`)
    return out
  }
  if (surface.endsWith('ずに')) {
    fromNegativeStem(rest(2), out, surface)
    return out
  }
  if (surface.endsWith('ない')) {
    fromNegativeStem(rest(2), out, surface)
    return out
  }
  if (surface.endsWith('ず')) {
    fromNegativeStem(rest(1), out, surface)
    return out
  }

  // Causative and passive forms are checked from longest to shortest because
  // させられる contains both せられる and られる.
  if (surface.endsWith('させられる')) {
    const stem = rest(6)
    add(`${stem}る`)
    add(`${stem}ない`)
  }
  if (surface.endsWith('せられる')) {
    add(`${rest(4)}ない`)
    return out
  }
  if (surface.endsWith('される')) {
    add(`${rest(3)}する`)
    return out
  }
  if (surface.endsWith('られる')) {
    const stem = rest(3)
    add(`${stem}る`)
    add(`${stem}ない`)
    return out
  }
  if (surface.endsWith('れる')) {
    const stem = rest(2)
    const last = stem.at(-1)
    if (last && negativeRow[last]) add(`${stem.slice(0, -1)}ない`)
    return out
  }
  if (surface.endsWith('させる')) {
    const stem = rest(3)
    add(`${stem}る`)
    add(`${stem}ない`)
    return out
  }
  if (surface.endsWith('せる')) {
    const stem = rest(2)
    const last = stem.at(-1)
    if (last && negativeRow[last]) add(`${stem.slice(0, -1)}ない`)
    return out
  }

  // Conditional forms commonly appear at the end of fixed patterns.
  if (surface.endsWith('ければ')) {
    add(`${rest(3)}い`)
    return out
  }
  if (surface.endsWith('れば')) {
    add(`${rest(2)}る`)
    return out
  }
  if (surface.endsWith('ば') && surface.length >= 3) {
    const stem = rest(2)
    const kana = surface.at(-2)
    if (kana && conditionalRow[kana]) add(`${stem}${conditionalRow[kana]}`)
    return out
  }

  // Past forms. なかった/だった/かった must precede った.
  if (surface.endsWith('だった')) {
    add(`${rest(3)}だ`)
  } else if (surface.endsWith('かった')) {
    add(`${rest(3)}い`)
  } else if (surface.endsWith('った')) {
    godanPast(rest(2), out, surface)
  } else if (surface.endsWith('いた')) {
    add(`${rest(2)}く`)
  } else if (surface.endsWith('いだ')) {
    add(`${rest(2)}ぐ`)
  } else if (surface.endsWith('んだ')) {
    const stem = rest(2)
    add(`${stem}ぬ`)
    add(`${stem}ぶ`)
    add(`${stem}む`)
  } else if (surface.endsWith('した')) {
    add(`${rest(2)}す`)
    add(`${rest(2)}する`)
  }
  // The generic ichidan past also covers する verbs such as ことにした.
  if (surface.endsWith('た')) add(`${rest(1)}る`)

  // Te forms. Longer endings first so いて never becomes て + る.
  if (surface.endsWith('って')) {
    godanPast(rest(2), out, surface)
  } else if (surface.endsWith('いて')) {
    add(`${rest(2)}く`)
  } else if (surface.endsWith('いで')) {
    add(`${rest(2)}ぐ`)
  } else if (surface.endsWith('んで')) {
    const stem = rest(2)
    add(`${stem}ぬ`)
    add(`${stem}ぶ`)
    add(`${stem}む`)
  } else if (surface.endsWith('して')) {
    add(`${rest(2)}す`)
    add(`${rest(2)}する`)
  }
  if (surface.endsWith('て')) add(`${rest(1)}る`)

  if (surface.endsWith('です')) {
    add(rest(2))
    add(`${rest(2)}だ`)
  }

  return out
}

// Common conjugated endings that can reduce to a dictionary form. The cheap
// guard keeps random substrings out of the breadth-first search.
const reducibleEnding =
  /(?:ていました|ています|ていなかった|ていない|ていた|ている|でいました|でいます|でいた|でいる|ませんでした|ません|ました|ます|なかった|ないで|なくて|ずに|ない|ず|させられる|せられる|される|られる|れる|させる|せる|ければ|れば|ば|だった|かった|った|いた|いだ|んだ|した|た|って|いて|いで|んで|して|て|です)$/u

// Return candidate dictionary forms for a conjugated Japanese surface, in
// breadth-first order. Intermediate forms such as 気がつかない are kept so
// both phrase tables and offline dictionaries can match at whichever step
// they contain an entry.
export function japaneseBaseCandidates(surface: string): string[] {
  if (surface.length < 2 || !reducibleEnding.test(surface)) return []
  const seen = new Set<string>([surface])
  const result: string[] = []
  let layer = [surface]
  for (let depth = 0; depth < 4 && layer.length > 0; depth++) {
    const next: string[] = []
    for (const item of layer) {
      for (const candidate of expandJapanese(item)) {
        if (seen.has(candidate)) continue
        seen.add(candidate)
        result.push(candidate)
        if (result.length >= 32) return result
        next.push(candidate)
      }
    }
    layer = next
  }
  return result
}

// ICU splits Japanese verb endings across several tokens. Accept a longer
// reading only when the packaged lexicon recognizes that exact inflection.
export function japaneseSpan(text: string, hit: number, word: Span, index: LevelIndex): Span {
  const from = Math.max(0, hit - 17)
  const limit = Math.min(text.length, hit + 18)
  let best = word
  for (let start = from; start <= word.start; start++) {
    if (!/[\p{Script=Han}\p{Script=Hiragana}]/u.test(text[start])) continue
    const max = Math.min(start + (index.maxLength?.(text.charCodeAt(start)) ?? 18) + 8, limit)
    for (let end = max; end >= word.end && end - start > best.end - best.start; end--) {
      const surface = text.slice(start, end)
      if (/[、。！？\s]/.test(surface)) continue
      let found = index.get(surface)
      if (!found) {
        for (const base of japaneseBaseCandidates(surface)) {
          found = index.get(base)
          if (found) break
        }
      }
      if (found && found.lemma.length > 1 && found.lemma !== surface) {
        best = { start, end }
        break
      }
    }
  }
  return best
}
