import type { Language } from '../language/courses'
import { type Book, commitLibrary, importFile } from './data'

type ShelfChange =
  | { kind: 'upload'; file: File }
  | { kind: 'rename'; id: string; title: string }
  | { kind: 'remove'; id: string }
export interface ShelfAccess {
  profile: Language
  books: readonly Book[]
  apply: (change: ShelfChange, signal: AbortSignal) => Promise<void>
}
export class MissingBook extends Error {}

export async function applyShelfChange(
  profile: Language,
  books: readonly Book[],
  change: ShelfChange,
  signal: AbortSignal,
) {
  signal.throwIfAborted()
  if (change.kind === 'upload') return (await importFile(change.file, profile, signal)).library
  const target = books.find((book) => book.id === change.id && book.profile === profile)
  if (!target) throw new MissingBook()
  const next = await commitLibrary(
    profile,
    (previous) => {
      if (!previous.books.some((book) => book.id === target.id)) throw new MissingBook()
      const books =
        change.kind === 'remove'
          ? previous.books.filter((book) => book.id !== target.id)
          : previous.books.map((book) => (book.id === target.id ? { ...book, title: change.title } : book))
      return { ...previous, books }
    },
    change.kind === 'remove' && !target.sample ? { kind: 'remove', id: target.id } : undefined,
    signal,
  )
  return next
}
