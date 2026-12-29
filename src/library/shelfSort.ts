import { z } from 'zod'
import type { Book } from './storage/model'

export const shelfSortSchema = z.enum(['recent', 'added', 'progress', 'title']).catch('recent')
export type ShelfSort = z.infer<typeof shelfSortSchema>

function newestFirst(a: number | undefined, b: number | undefined) {
  if (a === b) return 0
  if (a === undefined) return 1
  if (b === undefined) return -1
  return b - a
}

function compareBy(sort: Exclude<ShelfSort, 'title'>, a: Book, b: Book) {
  if (sort === 'recent') {
    return newestFirst(a.lastOpenedAt, b.lastOpenedAt) || newestFirst(a.addedAt, b.addedAt)
  }
  if (sort === 'added') return newestFirst(a.addedAt, b.addedAt)
  return b.progress - a.progress || newestFirst(a.lastOpenedAt, b.lastOpenedAt)
}

// Sorting keeps the existing library order as the final tiebreaker, which is
// also the reverse import order for books without timestamps.
export function sortBooks(books: readonly Book[], sort: ShelfSort): Book[] {
  return books
    .map((book, index) => ({ book, index }))
    .sort((left, right) => {
      const order =
        sort === 'title'
          ? left.book.title.localeCompare(right.book.title)
          : compareBy(sort, left.book, right.book)
      return order || left.index - right.index
    })
    .map(({ book }) => book)
}
