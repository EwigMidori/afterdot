import { normalizeTerm } from '../../language/courses'
import type { ExplanationLanguage } from '../../language/pairs'
import { isSentence, type Word } from '../schema'

type Expression = Pick<Word, 'kind' | 'term' | 'lemma' | 'sentence'>
interface Sense {
  text: string
  label?: string
  part?: string
  qualifier?: string
}

export function expressionKey(word: Expression) {
  const surface = normalizeTerm(word.term)
  if (isSentence(word)) return `sentence:${surface}`
  if (!word.lemma || word.lemma === word.term) return `word:${surface}`
  const lemma = normalizeTerm(word.lemma)
  // A one-word provider lemma is insufficient evidence to merge a phrase with a single verb.
  const key = lemma && (!surface.includes(' ') || lemma.includes(' ')) ? lemma : surface
  return `word:${key}`
}

const partOfSpeech = /^(v|vt|vi|n|a|adj|adv|prep|pron|conj|int|num|pl|det|aux|art)\.\s*/u
const primary = {
  'zh-Hans': /^([\p{Script=Han}]{2,8})(?=$|[、,;]|\()/u,
  en: /^([a-z]+(?:[' -][a-z]+){0,5})(?=$|[,;]|\()/u,
}
export function describeSense(meaning: string, language: ExplanationLanguage): Sense {
  const clean = normalizeTerm(meaning)
  const text =
    clean
      .replace(/\s*([、,;()])\s*/gu, '$1')
      .replace(/[。.]$/u, '')
      .trimEnd() || clean
  const prefix = text.match(partOfSpeech)
  const gloss = prefix ? text.slice(prefix[0].length) : text
  const label = gloss.match(primary[language])?.[1]
  const qualifier = label ? gloss.slice(label.length).match(/^\(([^()]+)\)/u)?.[1] : undefined
  return { text, label, part: prefix?.[1], qualifier }
}

// A sentence match never overrides the meaning. Only the first concise gloss can
// bridge a short lookup and an expanded translation, never a substring or a later gloss.
export function compareSenses(left: Sense, right: Sense): 'exact' | 'primary' | 'different' {
  if (left.text === right.text) return 'exact'
  if (!left.label || left.label !== right.label) return 'different'
  if (left.part && right.part && left.part !== right.part) return 'different'
  if (left.qualifier && right.qualifier && left.qualifier !== right.qualifier) return 'different'
  return 'primary'
}
