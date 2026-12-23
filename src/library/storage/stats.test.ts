// @vitest-environment node
import 'fake-indexeddb/auto'
import { deleteDB } from 'idb'
import { beforeEach, expect, it } from 'vitest'
import {
  type Book,
  BookFileNotSyncedError,
  commitLibrary,
  type Library,
  metadataOnlyBookIds,
  readFile,
  readLibraryStorageSummary,
  readOptionalFile,
  replaceLibraries,
  summarizeLibraryStorage,
} from '../data'
import { guideBook } from './model'

beforeEach(async () => {
  await deleteDB('afterdot-library')
})

const syncedBook: Book = {
  id: 'book-synced',
  profile: 'en',
  title: 'Synced Novel',
  author: 'Author A',
  format: 'epub',
  progress: 0.2,
  cfi: 'c1',
  bookmarks: [],
}

const pausedLocalBook: Book = {
  id: 'book-paused-local',
  profile: 'en',
  title: 'Big Local Textbook',
  author: 'Author B',
  format: 'epub',
  progress: 0.5,
  cfi: 'c2',
  bookmarks: [],
  syncFile: false,
  fileBytes: 5_000_000,
}

const metadataOnlyBook: Book = {
  id: 'book-metadata-only',
  profile: 'ja',
  title: 'Remote Unsynced Book',
  author: 'Author C',
  format: 'txt',
  progress: 0.8,
  cfi: 'c3',
  bookmarks: [],
  syncFile: false,
  fileBytes: 2_500_000,
}

it('separates synced bytes, local-only unsynced bytes, and metadata-only books', () => {
  const libraries: Record<'en' | 'ja', Library> = {
    en: { books: [guideBook('en'), syncedBook, pausedLocalBook], words: [], familiar: [] },
    ja: { books: [metadataOnlyBook], words: [], familiar: [] },
  }
  const fileSizes = new Map<string, number>([
    [syncedBook.id, 1_200_000],
    [pausedLocalBook.id, 5_000_000],
  ])

  const summary = summarizeLibraryStorage(libraries, fileSizes)
  expect(summary.totalLocalBytes).toBe(6_200_000)
  expect(summary.syncedBytes).toBe(1_200_000)
  expect(summary.localOnlyBytes).toBe(5_000_000)
  expect(summary.metadataOnlyCount).toBe(1)
  expect(summary.books).toEqual([
    {
      id: 'book-synced',
      profile: 'en',
      title: 'Synced Novel',
      format: 'epub',
      syncFile: true,
      hasLocalFile: true,
      metadataOnly: false,
      localBytes: 1_200_000,
      knownBytes: 1_200_000,
      syncedBytes: 1_200_000,
      localOnlyBytes: 0,
    },
    {
      id: 'book-paused-local',
      profile: 'en',
      title: 'Big Local Textbook',
      format: 'epub',
      syncFile: false,
      hasLocalFile: true,
      metadataOnly: false,
      localBytes: 5_000_000,
      knownBytes: 5_000_000,
      syncedBytes: 0,
      localOnlyBytes: 5_000_000,
    },
    {
      id: 'book-metadata-only',
      profile: 'ja',
      title: 'Remote Unsynced Book',
      format: 'txt',
      syncFile: false,
      hasLocalFile: false,
      metadataOnly: true,
      localBytes: 0,
      knownBytes: 2_500_000,
      syncedBytes: 0,
      localOnlyBytes: 0,
    },
  ])
  expect(metadataOnlyBookIds(libraries, fileSizes)).toEqual(new Set(['book-metadata-only']))
})

it('reads IndexedDB storage summary, reports BookFileNotSyncedError for metadata-only books, and supports re-attaching the file', async () => {
  const libraries: Record<'en' | 'ja', Library> = {
    en: { books: [syncedBook, pausedLocalBook], words: [], familiar: [] },
    ja: { books: [metadataOnlyBook], words: [], familiar: [] },
  }
  const syncedFile = new File(['hello world'], 'synced.epub')
  const pausedFile = new File(['local large binary payload'], 'paused.epub')
  await replaceLibraries(
    libraries,
    new Map([
      [syncedBook.id, syncedFile],
      [pausedLocalBook.id, pausedFile],
    ]),
  )

  const summary = await readLibraryStorageSummary()
  expect(summary.syncedBytes).toBe(syncedFile.size)
  expect(summary.localOnlyBytes).toBe(pausedFile.size)
  expect(summary.totalLocalBytes).toBe(syncedFile.size + pausedFile.size)
  expect(summary.metadataOnlyCount).toBe(1)

  expect(await readOptionalFile(metadataOnlyBook)).toBeNull()
  await expect(readFile(metadataOnlyBook)).rejects.toBeInstanceOf(BookFileNotSyncedError)

  // Re-importing the original file onto the metadata-only record restores reading.
  const reimported = new File(['original japanese text'], 'remote.txt')
  await commitLibrary(
    'ja',
    (prev) => ({
      ...prev,
      books: prev.books.map((item) =>
        item.id === metadataOnlyBook.id ? { ...item, fileBytes: reimported.size } : item,
      ),
    }),
    { kind: 'insert', id: metadataOnlyBook.id, file: reimported },
  )
  expect(await (await readFile(metadataOnlyBook)).text()).toBe('original japanese text')
  const after = await readLibraryStorageSummary()
  expect(after.metadataOnlyCount).toBe(0)
  expect(after.localOnlyBytes).toBe(pausedFile.size + reimported.size)
})

it('enforces Rust-parity IndexedDB invariants: blocks overwriting bound binary and blocks enabling syncFile without a file', async () => {
  const libraries: Record<'en' | 'ja', Library> = {
    en: { books: [syncedBook, pausedLocalBook], words: [], familiar: [] },
    ja: { books: [metadataOnlyBook], words: [], familiar: [] },
  }
  const syncedFile = new File(['original synced bytes'], 'synced.epub')
  const pausedFile = new File(['original paused bytes'], 'paused.epub')
  await replaceLibraries(
    libraries,
    new Map([
      [syncedBook.id, syncedFile],
      [pausedLocalBook.id, pausedFile],
    ]),
  )

  // 1. Attempting to insert/overwrite an already-bound book binary MUST fail and keep original bytes intact.
  const attackerFile = new File(['overwritten bytes'], 'tampered.epub')
  await expect(
    commitLibrary('en', (prev) => prev, { kind: 'insert', id: syncedBook.id, file: attackerFile }),
  ).rejects.toThrow(/已存在|already exists/)
  expect(await (await readFile(syncedBook)).text()).toBe('original synced bytes')

  await expect(
    commitLibrary(
      'en',
      (prev) => ({
        ...prev,
        books: prev.books.map((item) =>
          item.id === pausedLocalBook.id ? { ...item, syncFile: true } : item,
        ),
      }),
      { kind: 'insert', id: pausedLocalBook.id, file: attackerFile },
    ),
  ).rejects.toThrow(/已存在|already exists/)
  expect(await (await readFile(pausedLocalBook)).text()).toBe('original paused bytes')

  // 2. Flipping a metadata-only book (no local file) to syncFile=true or undefined without insert MUST fail and roll back.
  await expect(
    commitLibrary('ja', (prev) => ({
      ...prev,
      books: prev.books.map((item) => (item.id === metadataOnlyBook.id ? { ...item, syncFile: true } : item)),
    })),
  ).rejects.toThrow(/缺少原书|original book is missing/)
  await expect(
    commitLibrary('ja', (prev) => ({
      ...prev,
      books: prev.books.map((item) => {
        if (item.id !== metadataOnlyBook.id) return item
        const { syncFile: _removed, ...rest } = item
        return rest
      }),
    })),
  ).rejects.toThrow(/缺少原书|original book is missing/)
  expect(await readOptionalFile(metadataOnlyBook)).toBeNull()

  // 3. Attaching the original file while simultaneously flipping syncFile back to true succeeds and becomes readable.
  const restoredFile = new File(['restored japanese book'], 'remote.txt')
  await commitLibrary(
    'ja',
    (prev) => ({
      ...prev,
      books: prev.books.map((item) =>
        item.id === metadataOnlyBook.id ? { ...item, syncFile: true, fileBytes: restoredFile.size } : item,
      ),
    }),
    { kind: 'insert', id: metadataOnlyBook.id, file: restoredFile },
  )
  expect(await (await readFile({ ...metadataOnlyBook, syncFile: true })).text()).toBe(
    'restored japanese book',
  )
  const summary = await readLibraryStorageSummary()
  expect(summary.metadataOnlyCount).toBe(0)
  expect(summary.syncedBytes).toBe(syncedFile.size + restoredFile.size)

  // Once bound, a second insert attempt on the newly bound book MUST also be rejected.
  await expect(
    commitLibrary('ja', (prev) => prev, { kind: 'insert', id: metadataOnlyBook.id, file: attackerFile }),
  ).rejects.toThrow(/已存在|already exists/)
  expect(await (await readFile({ ...metadataOnlyBook, syncFile: true })).text()).toBe(
    'restored japanese book',
  )
})
