import { explanationLanguage } from '../../language/pairs'

// Inline labels show only the first sense. The overlay clips to the measured word width.
export function shortMeaning(value: string) {
  const first = value
    .trim()
    .split(/[，,、；;。\n]/u)[0]
    .trim()
  if (explanationLanguage() === 'en') {
    const gloss = first.replace(/^(?:adj|adv|n|v|vt|vi|prep|conj)\.\s+/i, '')
    return /\p{Script=Latin}/u.test(gloss) ? gloss : ''
  }
  const gloss = first.replace(/^[a-z.]+\s+/i, '')
  if (!/\p{Script=Han}/u.test(gloss)) return ''
  const chars = Array.from(gloss)
  return chars.length > 7 ? `${chars.slice(0, 6).join('')}…` : gloss
}
