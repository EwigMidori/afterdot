import { explanationLanguage, t } from '../language/pairs'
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
  createId: () => string
  report: (message: string) => void
}
export interface Meaning {
  gloss: string
  lemma?: string
  pronunciation?: string
  translation?: string
}
export type PendingMeaning = () => Promise<Meaning | undefined>

export function collection(words: Word[], { save, createId, report }: Dependencies) {
  const lookup = collectionLookup(words)
  const language = explanationLanguage()
  const find = (expression: Expression) => lookup({ ...expression, explanationLanguage: language })
  return {
    status(expression: Expression) {
      const found = find(expression)
      return found?.sameContext ? 'collected' : found ? 'another' : 'new'
    },
    async collect(expression: Expression, follow?: PendingMeaning) {
      if (find(expression)?.sameContext) return
      const word = newWord({ ...expression, explanationLanguage: language, id: createId() })
      const completion = word.status === 'pending' && follow ? follow().catch(() => undefined) : undefined
      await save(word)
      if (!completion) return
      // An accepted query stays associated with that capture after the reader moves on.
      const answer = await completion
      if (!answer?.gloss) return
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
  }
}
