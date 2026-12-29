import { isTauri } from '@tauri-apps/api/core'
import { z } from 'zod'
import { typographySettings } from '../appearance/typography'
import { bookMime, requireBookFormat } from '../engine/formats'
import { type Language, languages, studySettings } from '../language/courses'
import { explanationLanguages, supportsPair, t } from '../language/pairs'
import { readClassic } from '../samples/classics'
import { shelfSortSchema } from './shelfSort'
import {
  type ReadingActivity,
  type ReadingActivityDelta,
  readStoredReadingActivity,
  recordReadingActivity,
  writeStoredReadingActivity,
} from './storage/activity'
import {
  browserFile,
  browserFileOptional,
  browserFileSizes,
  readBrowserLibrary,
  replaceBrowserLibraries,
  updateBrowserLibrary,
  updateBrowserReading,
} from './storage/indexed'
import {
  type Book,
  builtInBook,
  type FileChange,
  type Library,
  type Mutation,
  type ReadingPatch,
  readingPatch,
  validateRestore,
} from './storage/model'
import { nativeLibrary } from './storage/native'
import { onlineDefault } from './storage/online'
import { type LibraryStorageSummary, summarizeLibraryStorage } from './storage/stats'

export {
  type DailyReadingSummary,
  MAX_ACTIVITY_ENTRIES,
  MAX_DAILY_EN_WORDS,
  MAX_DAILY_JA_CHARS,
  MAX_DAILY_SECONDS,
  mergeReadingActivity,
  normalizeReadingActivity,
  type ReadingActivity,
  type ReadingActivityDelta,
  type ReadingActivityEntry,
  type ReadingTotals,
  readingActivityDeltaSchema,
  readingActivityEntrySchema,
  readingActivitySchema,
  recordReadingActivity,
  sameReadingActivity,
  summarizeDailyReading,
  summarizeReadingTotals,
} from './storage/activity'
export {
  type Book,
  BookFileNotSyncedError,
  isBookFileSynced,
  type Library,
  librarySchema,
  type ReadingPatch,
} from './storage/model'
export {
  type BookStorageItem,
  type LibraryStorageSummary,
  metadataOnlyBookIds,
  summarizeLibraryStorage,
} from './storage/stats'

export const dailyGoalSchema = z.strictObject({
  enabled: z.boolean(),
  mode: z.enum(['minutes', 'words']),
  target: z.int().min(1).max(100_000),
})
export type DailyGoal = z.infer<typeof dailyGoalSchema>

export const settings = z
  .object({
    columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).catch(3),
    study: studySettings,
    pure: z.boolean().catch(false),
    readingTint: z.enum(['off', 'pos-calm', 'beeline']).default('off').catch('off'),
    inlineGloss: z.boolean().optional().catch(undefined),
    furigana: z.enum(['off', 'difficult', 'all']).default('off').catch('off'),
    online: z.boolean().catch(onlineDefault),
    theme: z.enum(['light', 'paper', 'sage', 'mist', 'dark', 'oled']).catch('light'),
    nightImages: z.enum(['original', 'dim', 'invert']).optional().catch(undefined),
    dailyGoal: dailyGoalSchema.optional().catch(undefined),
    typography: typographySettings.optional().catch(undefined),
    mode: z.enum(['list', 'grid']).catch('grid'),
    shelfSort: shelfSortSchema.optional(),
    fontSize: z.number().min(14).max(32).catch(20),
    flow: z.enum(['paginated', 'scrolled']).catch('paginated'),
    profile: languages.catch('en'),
    explanationLanguage: explanationLanguages.catch('zh-Hans'),
  })
  .overwrite((prefs) =>
    supportsPair(prefs.explanationLanguage, prefs.profile)
      ? prefs
      : { ...prefs, explanationLanguage: 'zh-Hans' },
  )
export type Preferences = z.infer<typeof settings>

export function readLibrary(profile: Language) {
  return isTauri() ? nativeLibrary.read(profile) : readBrowserLibrary(profile)
}

// A background restore may only replace a snapshot still current in this window.
let revision = 0
let pending = 0
export function libraryRevision() {
  return revision
}

async function write<T>(action: () => Promise<T>, source: 'restore' | 'edit' | 'sync' = 'edit'): Promise<T> {
  pending++
  try {
    const value = await action()
    revision++
    if (typeof window !== 'undefined') {
      if (source === 'restore') window.dispatchEvent(new Event('afterdot:library-restored'))
      window.dispatchEvent(new Event('afterdot:library-changed'))
    }
    return value
  } finally {
    pending--
  }
}

export function commitLibrary(
  profile: Language,
  mutate: Mutation,
  change?: FileChange,
  signal?: AbortSignal,
) {
  return write(() =>
    isTauri()
      ? nativeLibrary.commit(profile, mutate, change, signal)
      : updateBrowserLibrary(profile, mutate, change),
  )
}

export async function updateReading(profile: Language, bookId: string, patch: ReadingPatch): Promise<void> {
  const changes = readingPatch.parse(patch)
  return write(() =>
    isTauri()
      ? nativeLibrary.updateReading(profile, bookId, changes)
      : updateBrowserReading(profile, bookId, changes),
  )
}

export async function readFile(book: Book, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (book.edition === 'complete') return readClassic(book.profile, book.id)
  const sample = builtInBook(book)
  if (sample) return new File([sample.text], `${sample.id}.txt`, { type: 'text/plain' })
  const blob = await (isTauri() ? nativeLibrary.file(book, signal) : browserFile(book))
  return new File([blob], `${book.title}.${book.format}`, { type: bookMime(book.format) })
}

export async function readOptionalFile(book: Book, signal?: AbortSignal): Promise<File | null> {
  signal?.throwIfAborted()
  if (book.edition === 'complete') return readClassic(book.profile, book.id)
  const sample = builtInBook(book)
  if (sample) return new File([sample.text], `${sample.id}.txt`, { type: 'text/plain' })
  const blob = await (isTauri() ? nativeLibrary.optionalFile(book, signal) : browserFileOptional(book))
  if (!blob) return null
  return new File([blob], `${book.title}.${book.format}`, { type: bookMime(book.format) })
}

export async function readBookFileSizes(): Promise<Map<string, number>> {
  if (!isTauri()) return browserFileSizes()
  const [en, ja] = await Promise.all([nativeLibrary.fileSizes('en'), nativeLibrary.fileSizes('ja')])
  return new Map([...en, ...ja])
}

export async function readLibraryStorageSummary(): Promise<LibraryStorageSummary> {
  const [en, ja, sizes] = await Promise.all([readLibrary('en'), readLibrary('ja'), readBookFileSizes()])
  return summarizeLibraryStorage({ en, ja }, sizes)
}

export function readReadingActivity(): Promise<ReadingActivity> {
  return readStoredReadingActivity()
}

export function writeReadingActivity(entries: ReadingActivity): Promise<void> {
  return write(() => writeStoredReadingActivity(entries), 'edit')
}

export function appendReadingActivity(delta: ReadingActivityDelta): Promise<ReadingActivity> {
  return write(async () => {
    const current = await readStoredReadingActivity()
    const next = recordReadingActivity(current, delta)
    await writeStoredReadingActivity(next)
    return next
  }, 'edit')
}

async function replace(
  libraries: Record<Language, Library>,
  files: Map<string, File>,
  source: 'restore' | 'sync',
  readingActivity?: ReadingActivity,
): Promise<void> {
  const parsed = validateRestore(libraries, files)
  return write(async () => {
    let previousActivity: ReadingActivity | undefined
    if (readingActivity !== undefined) {
      previousActivity = await readStoredReadingActivity()
      await writeStoredReadingActivity(readingActivity)
    }
    try {
      await (isTauri() ? nativeLibrary.replace(parsed, files) : replaceBrowserLibraries(parsed, files))
    } catch (cause) {
      if (previousActivity !== undefined) {
        await writeStoredReadingActivity(previousActivity).catch(() => undefined)
      }
      throw cause
    }
  }, source)
}

export function replaceLibraries(libraries: Record<Language, Library>, files: Map<string, File>) {
  return replace(libraries, files, 'restore')
}

export async function replaceIfCurrent(
  libraries: Record<Language, Library>,
  files: Map<string, File>,
  expectedRevision: number,
  readingActivity?: ReadingActivity,
): Promise<boolean> {
  if (pending || revision !== expectedRevision) return false
  await replace(libraries, files, 'sync', readingActivity)
  return true
}

export async function replaceReadingActivityIfCurrent(
  readingActivity: ReadingActivity,
  expectedRevision: number,
): Promise<boolean> {
  if (pending || revision !== expectedRevision) return false
  await write(() => writeStoredReadingActivity(readingActivity), 'sync')
  return true
}

export class InvalidBook extends Error {}
export async function importFile(file: File, profile: Language, signal?: AbortSignal) {
  const { inspectBook } = await import('./inspect')
  signal?.throwIfAborted()
  const metadata = await inspectBook(file).catch((cause: unknown) => {
    throw new InvalidBook(
      cause instanceof Error ? cause.message : t('无法打开书籍。', 'Could not open the book.'),
      { cause },
    )
  })
  signal?.throwIfAborted()
  const name = file.name.trim()
  const id = crypto.randomUUID()
  const copy = isTauri() ? file : new File([await file.arrayBuffer()], name, { type: file.type })
  const book: Book = {
    id,
    profile,
    title: metadata.title?.trim() || name.replace(/\.[^.]+$/, '') || t('无标题', 'Untitled'),
    author: metadata.author ?? '',
    format: requireBookFormat(file.name),
    progress: 0,
    cfi: '',
    bookmarks: [],
    cover: metadata.cover,
    chapters: metadata.chapters,
    fileBytes: copy.size > 0 ? copy.size : undefined,
    addedAt: Date.now(),
  }
  signal?.throwIfAborted()
  const library = await commitLibrary(
    profile,
    (prev) => ({ ...prev, books: [book, ...prev.books] }),
    {
      kind: 'insert',
      file: copy,
      id,
    },
    signal,
  )
  return { book, library }
}
