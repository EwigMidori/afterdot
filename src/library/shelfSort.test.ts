import { expect, it } from 'vitest'
import { sortBooks } from './shelfSort'
import type { Book } from './storage/model'

function book(id: string, patch: Partial<Book> = {}): Book {
  return {
    id,
    title: id,
    author: '',
    profile: 'en',
    format: 'txt',
    progress: 0,
    cfi: '',
    bookmarks: [],
    ...patch,
  }
}

it('default recent sort puts the latest opened book first and falls back to addedAt then original order', () => {
  const books = [
    book('legacy-a'),
    book('legacy-b'),
    book('added-early', { addedAt: 100 }),
    book('added-late', { addedAt: 300 }),
    book('opened-old', { lastOpenedAt: 200, addedAt: 400 }),
    book('opened-new', { lastOpenedAt: 500, addedAt: 50 }),
  ]
  expect(sortBooks(books, 'recent').map((item) => item.id)).toEqual([
    'opened-new',
    'opened-old',
    'added-late',
    'added-early',
    'legacy-a',
    'legacy-b',
  ])
})

it('added sort orders newest additions first and keeps legacy books in their stored reverse-import order', () => {
  const books = [
    book('legacy-first'),
    book('legacy-second'),
    book('updated', { addedAt: 200 }),
    book('newest', { addedAt: 900 }),
    book('oldest', { addedAt: 50 }),
  ]
  expect(sortBooks(books, 'added').map((item) => item.id)).toEqual([
    'newest',
    'updated',
    'oldest',
    'legacy-first',
    'legacy-second',
  ])
})

it('progress sort orders by reading progress and breaks ties by last opened time', () => {
  const books = [
    book('half-old', { progress: 0.5, lastOpenedAt: 100 }),
    book('low', { progress: 0.1, lastOpenedAt: 999 }),
    book('half-new', { progress: 0.5, lastOpenedAt: 300 }),
    book('done', { progress: 1 }),
  ]
  expect(sortBooks(books, 'progress').map((item) => item.id)).toEqual(['done', 'half-new', 'half-old', 'low'])
})

it('title sort compares localized titles and keeps equal titles stable', () => {
  const books = [
    book('b', { title: 'Banana' }),
    book('a', { title: 'apple' }),
    book('c', { title: 'Cherry' }),
    book('a2', { title: 'apple' }),
  ]
  const titles = sortBooks(books, 'title').map((item) => item.id)
  expect(titles.indexOf('c')).toBeGreaterThan(titles.indexOf('a'))
  expect(titles.indexOf('a')).toBeLessThan(titles.indexOf('b'))
  expect(titles.indexOf('a2')).toBeGreaterThan(titles.indexOf('a'))
})

it('recent sort puts a book first immediately after its lastOpenedAt is refreshed', () => {
  const books = [
    book('first', { lastOpenedAt: 100 }),
    book('second', { lastOpenedAt: 200 }),
    book('third', { lastOpenedAt: 150 }),
  ]
  const reopened = books.map((item) => (item.id === 'first' ? { ...item, lastOpenedAt: 400 } : item))
  expect(sortBooks(reopened, 'recent')[0].id).toBe('first')
})
