import type { Language } from '../courses'

// Approximate difficulty for idiomatic combinations whose component words
// are often much easier than the expression. Exact dictionary tiers win.
const combinations: Record<Language, readonly (readonly string[])[]> = {
  en: [
    [],
    [
      'give up',
      'find out',
      'look after',
      'take part in',
      'pick up',
      'put on',
      'turn off',
      'take off',
      'wake up',
    ],
    [
      'turn over',
      'look forward to',
      'come across',
      'get rid of',
      'take place',
      'make up',
      'go through',
      'look into',
      'work out',
      'set out',
      'in fact',
      'set up',
      'pick out',
      'carry on',
      'at least',
    ],
    [
      'take into account',
      'make up for',
      'make sense of',
      'put up with',
      'take for granted',
      'bring up',
      'get away with',
      'get through',
      'give in',
      'let down',
      'on account of',
      'fall in love with',
      'come up with',
      'run for office',
      'keep in mind',
      'in terms of',
      'in a way',
    ],
    [
      'run counter to',
      'take issue with',
      'come to terms with',
      'make ends meet',
      'live up to',
      'in the wake of',
      'in light of',
      'on the verge of',
      'give rise to',
      'go out of the way',
      'on the other hand',
      'in the face of',
      'have a bearing on',
      'out of the question',
      'take a toll on',
    ],
  ],
  ja: [
    [],
    ['気をつける', '気になる', '気がする', 'ことがある'],
    ['目に入る', '気にする', '役に立つ', 'わけではない', 'ことにする', 'ことになる'],
    ['に違いない', 'に過ぎない', 'わけにはいかない', 'わけがない', '手に入れる', '声をかける'],
    ['を余儀なくされる', 'にほかならない', 'をはじめとして', 'とは限らない', 'に至るまで'],
  ],
}

export function phraseTiers(language: Language) {
  const tiers = new Map<string, number>()
  combinations[language].forEach((row, i) => {
    for (const form of row) tiers.set(form, i + 1)
  })
  return tiers
}
