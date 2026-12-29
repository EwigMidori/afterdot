import { normalizeTerm } from '../language/courses'
import { explanationLanguage, t } from '../language/pairs'
import { examplesOf } from '../learning/lib/collection'
import { type Example, isSentence } from '../learning/schema'
import { collectionLookup, completePending, newWord, type Word } from '../learning/word'

export interface Expression {
  kind?: 'word' | 'sentence'
  term: string
  meaning: string
  lemma?: string
  reading?: string
  sentence: string
  bookTitle: string
  translation: string
}

interface Dependencies {
  save: (word: Word) => Promise<void>
  remove?: (id: string) => Promise<void>
  createId: () => string
  report: (message: string) => void
  cancelledPending?: Set<string>
}
export interface Meaning {
  gloss: string
  lemma?: string
  pronunciation?: string
  translation?: string
}
export type PendingMeaning = () => Promise<Meaning | undefined>

function contextKey(example: Pick<Example, 'kind' | 'sentence' | 'bookTitle' | 'term'>) {
  return JSON.stringify([
    isSentence(example),
    example.bookTitle,
    normalizeTerm(example.term),
    normalizeTerm(example.sentence).replace(/[“”]/gu, '"'),
  ])
}

export function collection(
  words: Word[],
  { save, remove, createId, report, cancelledPending }: Dependencies,
) {
  const lookup = collectionLookup(words)
  const language = explanationLanguage()
  const cancelled = cancelledPending ?? new Set<string>()
  const find = (expression: Expression) => lookup({ ...expression, explanationLanguage: language })
  return {
    status(expression: Expression) {
      const found = find(expression)
      return found?.sameContext ? 'collected' : found ? 'another' : 'new'
    },
    async collect(expression: Expression, follow?: PendingMeaning) {
      if (find(expression)?.sameContext) return
      const word = newWord({ ...expression, explanationLanguage: language, id: createId() })
      const key = contextKey(expression)
      // Re-collecting the same context clears any earlier cancellation marker.
      cancelled.delete(key)
      cancelled.delete(word.id)
      const completion = word.status === 'pending' && follow ? follow().catch(() => undefined) : undefined
      await save(word)
      if (!completion) return
      // An accepted query stays associated with that capture after the reader moves on,
      // unless the user already removed the capture before completion arrived.
      const answer = await completion
      if (!answer?.gloss || cancelled.has(word.id) || cancelled.has(key)) return
      const enriched = completePending(word, {
        ...word,
        meaning: answer.gloss,
        reading: answer.pronunciation || word.reading,
        lemma: answer.lemma || word.lemma,
        translation: answer.translation || word.translation,
      })
      await save(enriched).catch(() =>
        report(
          t(
            '语境释义保存失败，原句仍在待补全中',
            'Could not save the definition. The sentence is still in Pending.',
          ),
        ),
      )
    },
    async uncollect(expression: Expression): Promise<boolean> {
      const found = find(expression)
      if (!found?.sameContext) return false
      if (!remove) return false
      const key = contextKey(expression)
      cancelled.add(key)
      cancelled.add(found.word.id)
      const remaining = examplesOf(found.word).filter((example) => contextKey(example) !== key)
      if (remaining.length === 0) {
        await remove(found.word.id)
        return true
      }
      const [primary, ...contexts] = remaining
      const updated: Word = {
        ...found.word,
        ...primary,
        contexts: contexts.length ? contexts : undefined,
      }
      // upsertWord union-merges contexts with any existing record sharing the same id/sense,
      // so replace the record cleanly by removing the old entry before saving the trimmed one.
      await remove(found.word.id)
      try {
        await save(updated)
      } catch (error) {
        await save(found.word).catch(() => {})
        throw error
      }
      return true
    },
  }
}
