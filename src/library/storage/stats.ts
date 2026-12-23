import { type Language, languages } from '../../language/courses'
import { type Book, isBookFileSynced, type Library } from './model'

export interface BookStorageItem {
  id: string
  profile: Language
  title: string
  format: Book['format']
  syncFile: boolean
  hasLocalFile: boolean
  metadataOnly: boolean
  localBytes: number
  knownBytes: number
  syncedBytes: number
  localOnlyBytes: number
}

export interface LibraryStorageSummary {
  books: BookStorageItem[]
  totalLocalBytes: number
  syncedBytes: number
  localOnlyBytes: number
  metadataOnlyCount: number
}

function safeBytes(value: number | undefined): number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : 0
}

export function summarizeLibraryStorage(
  libraries: Record<Language, Library>,
  fileSizes: ReadonlyMap<string, number>,
): LibraryStorageSummary {
  const books: BookStorageItem[] = []
  let totalLocalBytes = 0
  let syncedBytes = 0
  let localOnlyBytes = 0
  let metadataOnlyCount = 0

  for (const profile of languages.options) {
    for (const book of libraries[profile].books) {
      if (book.sample) continue
      const syncFile = isBookFileSynced(book)
      const hasLocalFile = fileSizes.has(book.id)
      const localBytes = hasLocalFile ? safeBytes(fileSizes.get(book.id)) : 0
      const knownBytes = hasLocalFile ? localBytes : safeBytes(book.fileBytes)
      const bookSyncedBytes = syncFile ? localBytes : 0
      const bookLocalOnlyBytes = syncFile ? 0 : localBytes
      const metadataOnly = !hasLocalFile

      if (metadataOnly) metadataOnlyCount++
      totalLocalBytes += localBytes
      syncedBytes += bookSyncedBytes
      localOnlyBytes += bookLocalOnlyBytes

      books.push({
        id: book.id,
        profile,
        title: book.title,
        format: book.format,
        syncFile,
        hasLocalFile,
        metadataOnly,
        localBytes,
        knownBytes,
        syncedBytes: bookSyncedBytes,
        localOnlyBytes: bookLocalOnlyBytes,
      })
    }
  }

  return { books, totalLocalBytes, syncedBytes, localOnlyBytes, metadataOnlyCount }
}

export function metadataOnlyBookIds(
  libraries: Record<Language, Library>,
  files: ReadonlyMap<string, unknown>,
): Set<string> {
  const ids = new Set<string>()
  for (const profile of languages.options) {
    for (const book of libraries[profile].books) {
      if (!book.sample && !files.has(book.id)) ids.add(book.id)
    }
  }
  return ids
}
