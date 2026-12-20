import { z } from 'zod'
import { explanationLanguages, t } from '../language/pairs'
import { languageProfile } from '../language/profile'
import { storedMemory } from './adapters/fsrs'
import { grades } from './domain/scheduler'
import { timestamp } from './lib/timestamp'

const contextSchema = z.object({
  kind: z.enum(['word', 'sentence']).optional(),
  term: z.string().trim().min(1),
  lemma: z.string().optional(),
  reading: z.string().optional(),
  sentence: z.string(),
  bookTitle: z.string(),
  translation: z.string(),
})
const reviewSchema = z.object({
  grade: z.enum(grades),
  reviewed: timestamp,
  due: timestamp,
  stability: z.number().nonnegative(),
})

export const wordSchema = contextSchema
  .extend({
    id: z.string().min(1),
    explanationLanguage: explanationLanguages.default('zh-Hans'),
    meaning: z.string(),
    created: z.int().nonnegative().max(8_640_000_000_000_000),
    status: z.enum(['pending', 'known', 'learning']),
    memory: storedMemory.optional(),
    contexts: z.array(contextSchema).optional(),
    history: z.array(reviewSchema).optional(),
  })
  .refine(
    (word) => {
      if (!word.id.trim()) return false
      if (word.status === 'pending') return !word.meaning.trim() && !word.memory && !word.history?.length
      if (word.memory && !word.meaning.trim()) return false
      if (word.status === 'learning' && !word.memory) return false
      return !word.history?.length || Boolean(word.memory)
    },
    t('词条与复习状态不一致', 'The word and its review status are inconsistent.'),
  )

export type Word = z.infer<typeof wordSchema>
export type Example = z.infer<typeof contextSchema>
export type ReviewEntry = z.infer<typeof reviewSchema>

function content(text: string) {
  return text
    .trim()
    .replace(/^[\p{P}\s]+|[\p{P}\s]+$/gu, '')
    .replace(/\s+/gu, ' ')
}

export function coversSentence(entry: Pick<Example, 'term' | 'sentence'>) {
  const term = content(entry.term)
  return term.length > 0 && term === content(entry.sentence)
}

// Old readers stored the selection twice, even for a lone word. Only infer
// a sentence when the original has a terminator and enough linguistic context.
export function isSentence(entry: Pick<Example, 'kind' | 'term' | 'sentence'>): boolean {
  if (entry.kind) return entry.kind === 'sentence'
  const text = entry.sentence.trim()
  if (!/[.!?。！？…][\p{Pe}\p{Pf}"'’”]*$/u.test(text) || !coversSentence(entry)) return false
  if (/\p{L}\s+\p{L}/u.test(text)) return true
  if (!/\p{Script=Hiragana}/u.test(text)) return false
  let words = 0
  for (const part of languageProfile('ja').wordSegments(text)) {
    if (part.isWordLike && ++words >= 3) return true
  }
  return false
}
