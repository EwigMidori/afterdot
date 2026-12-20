import { isTauri } from '@tauri-apps/api/core'
import { z } from 'zod'
import { typographySettings } from '../appearance/typography'
import { bookMime, requireBookFormat } from '../engine/formats'
import { type Language, languages, studySettings } from '../language/courses'
import { readClassic } from '../samples/classics'
import {
  browserFile,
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

export { type Book, type Library, librarySchema, type ReadingPatch } from './storage/model'

export const settings = z.object({
  columns: z.union([z.literal(2), z.literal(3), z.literal(4)]).catch(3),
  study: studySettings,
  pure: z.boolean().catch(false),
  inlineGloss: z.boolean().optional().catch(undefined),
  furigana: z.enum(['off', 'difficult', 'all']).default('off').catch('off'),
  // Preserve the v1 backup field when moving libraries between editions.
  online: z.boolean().catch(false),
  theme: z.enum(['light', 'paper', 'sage', 'mist', 'dark']).catch('light'),
  typography: typographySettings.optional().catch(undefined),
  mode: z.enum(['list', 'grid']).catch('grid'),
  fontSize: z.number().min(14).max(32).catch(20),
  flow: z.enum(['paginated', 'scrolled']).catch('paginated'),
  profile: languages.catch('en'),
})
export type Preferences = z.infer<typeof settings>

export function readLibrary(profile: Language) {
  return isTauri() ? nativeLibrary.read(profile) : readBrowserLibrary(profile)
}

export function commitLibrary(
  profile: Language,
  mutate: Mutation,
  change?: FileChange,
  signal?: AbortSignal,
) {
  return isTauri()
    ? nativeLibrary.commit(profile, mutate, change, signal)
    : updateBrowserLibrary(profile, mutate, change)
}

export async function updateReading(profile: Language, bookId: string, patch: ReadingPatch): Promise<void> {
  const changes = readingPatch.parse(patch)
  if (isTauri()) await nativeLibrary.updateReading(profile, bookId, changes)
  else await updateBrowserReading(profile, bookId, changes)
}

export async function readFile(book: Book, signal?: AbortSignal) {
  signal?.throwIfAborted()
  if (book.edition === 'complete') return readClassic(book.profile)
  const sample = builtInBook(book)
  if (sample) return new File([sample.text], `${sample.id}.txt`, { type: 'text/plain' })
  const blob = await (isTauri() ? nativeLibrary.file(book, signal) : browserFile(book))
  return new File([blob], `${book.title}.${book.format}`, { type: bookMime(book.format) })
}

export async function replaceLibraries(
  libraries: Record<Language, Library>,
  files: Map<string, File>,
): Promise<void> {
  const parsed = validateRestore(libraries, files)
  if (isTauri()) await nativeLibrary.replace(parsed, files)
  else await replaceBrowserLibraries(parsed, files)
}

export class InvalidBook extends Error {}
export async function importFile(file: File, profile: Language, signal?: AbortSignal) {
  const { inspectBook } = await import('./inspect')
  signal?.throwIfAborted()
  const metadata = await inspectBook(file).catch((cause: unknown) => {
    throw new InvalidBook(cause instanceof Error ? cause.message : '无法打开书籍。', { cause })
  })
  signal?.throwIfAborted()
  const name = file.name.trim()
  const id = crypto.randomUUID()
  const book: Book = {
    id,
    profile,
    title: metadata.title?.trim() || name.replace(/\.[^.]+$/, '') || '无标题',
    author: metadata.author ?? '',
    format: requireBookFormat(file.name),
    progress: 0,
    cfi: '',
    bookmarks: [],
    cover: metadata.cover,
    chapters: metadata.chapters,
  }
  // A file input may be backed by a revocable OS handle. Persist a stable
  // copy in browsers. The native path reads bounded chunks before returning.
  const copy = isTauri() ? file : new File([await file.arrayBuffer()], name, { type: file.type })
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
