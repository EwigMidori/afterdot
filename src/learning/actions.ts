import type { Word } from './word'

export type WordWriter = (word: Word) => void | Promise<void>
export type WordRemover = (id: string) => void | Promise<void>
export type CompleteWord = (word: Word) => Promise<Word>

export interface VocabularyProps {
  words: Word[]
  onSave: WordWriter
  onDelete: WordRemover
  complete?: CompleteWord
}
