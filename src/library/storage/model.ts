import { z } from 'zod'
import { bookFormats } from '../../engine/formats'
import { maxFileSize } from '../../engine/limits'
import { type Language, languages } from '../../language/courses'
import { wordSchema } from '../../learning/schema'
import { samples } from '../../samples'
import { classics } from '../../samples/classics'

const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,128}$/)
  .refine((value) => value !== '__proto__', '无效的书籍 ID')
const progress = z.number().min(0).max(1)
const location = z.object({ cfi: z.string(), progress, chapter: z.string(), href: z.string().optional() })
const cover = z
  .string()
  .max(160 * 1024)
  .regex(/^data:image\/(?:jpeg|png|webp);base64,[a-zA-Z0-9+/]+={0,2}$/)
const catalog = z
  .array(
    z.object({
      id,
      language: languages,
      title: z.string(),
      author: z.string(),
      text: z.string(),
      chapters: z.int().positive().optional(),
    }),
  )
  .parse(samples)

const bookSchema = z
  .object({
    id,
    title: z.string(),
    author: z.string(),
    profile: languages,
    sample: id.optional(),
    edition: z.literal('complete').optional(),
    format: bookFormats,
    progress,
    cfi: z.string(),
    bookmarks: z.array(location),
    cover: cover.optional(),
    chapters: z.int().positive().optional(),
  })
  .refine(
    (book) =>
      book.sample === undefined
        ? book.edition === undefined
        : book.id === book.sample &&
          book.format === 'txt' &&
          (book.edition === 'complete'
            ? classics[book.profile].id === book.id && classics[book.profile].chapters === book.chapters
            : catalog.some((sample) => sample.id === book.sample && sample.language === book.profile)),
    '未知的内置书籍',
  )
export type Book = z.infer<typeof bookSchema>
export const positionSchema = z.object({ cfi: z.string(), progress })
export const bookmarksSchema = z.array(location)
export const readingPatch = z
  .strictObject({
    cfi: z.string().optional(),
    progress: progress.optional(),
    bookmarks: bookmarksSchema.optional(),
  })
  .refine(
    (data) => data.cfi !== undefined || data.progress !== undefined || data.bookmarks !== undefined,
    '阅读数据为空',
  )
export type ReadingPatch = Partial<Pick<Book, 'cfi' | 'progress' | 'bookmarks'>>
const familiar = z.array(z.string().min(1).max(72)).max(30_000)
export const librarySchema = z
  .object({
    books: z.array(bookSchema),
    words: z.array(wordSchema),
    familiar: familiar.default([]),
  })
  .refine((value) => unique(value.books) && unique(value.words), '书籍或词条 ID 重复')
export type Library = z.infer<typeof librarySchema>

function unique(items: ReadonlyArray<{ id: string }>) {
  return new Set(items.map((item) => item.id)).size === items.length
}

export type FileChange = { kind: 'insert'; id: string; file: File } | { kind: 'remove'; id: string }
export type Mutation = (previous: Library) => Library

export function builtInBook(book: Book) {
  return catalog.find((item) => item.id === book.sample && item.language === book.profile)
}

export function guideBook(profile: Language): Book {
  const entry = classics[profile]
  return {
    ...entry,
    sample: entry.id,
    profile,
    edition: 'complete',
    format: 'txt',
    progress: 0,
    cfi: '',
    bookmarks: [],
  }
}

export function validateProfile(profile: Language, library: Library) {
  if (library.books.some((book) => book.profile !== profile)) throw new Error('书籍与语言档案不匹配')
}

export function newLibrary(profile: Language): Library {
  const classic = guideBook(profile)
  const books: Book[] = catalog
    .filter((item) => item.language === profile && item.id !== classic.id)
    .map((sample) => ({
      id: sample.id,
      title: sample.title,
      author: sample.author,
      profile,
      format: 'txt',
      sample: sample.id,
      progress: 0,
      cfi: '',
      bookmarks: [],
      chapters: sample.chapters,
    }))
  return { books: [classic, ...books], words: [], familiar: [] }
}

export { maxFileSize }
export function checkFile(file: Blob) {
  if (!(file instanceof Blob) || !file.size) throw new Error('书籍文件缺失或为空')
  if (file.size > maxFileSize) throw new Error('单本书请控制在 128 MB 以内')
}

export function validateRestore(libraries: Record<Language, Library>, files: Map<string, File>) {
  const all = new Set<string>()
  let expected = 0
  const parsed = z.object({ en: librarySchema, ja: librarySchema }).parse(libraries)
  for (const profile of languages.options) {
    const library = parsed[profile]
    validateProfile(profile, library)
    for (const book of library.books) {
      if (all.has(book.id)) throw new Error('书籍 ID 跨档案重复')
      all.add(book.id)
      if (book.sample) continue
      expected++
      const file = files.get(book.id)
      if (!file) throw new Error('备份缺少原书')
      checkFile(file)
    }
  }
  if (expected !== files.size) throw new Error('备份包含无法匹配的书籍')
  return parsed
}

export function validateMutation(profile: Language, previous: Library, next: Library, change?: FileChange) {
  if (previous.familiar !== next.familiar) familiar.parse(next.familiar)
  if (previous.words !== next.words) {
    if (!unique(next.words)) throw new Error('词条 ID 重复')
    const old = new Set(previous.words)
    for (const word of next.words) if (!old.has(word)) wordSchema.parse(word)
  }
  if (previous.books === next.books && !change) return
  if (!unique(next.books)) throw new Error('书籍 ID 重复')
  validateProfile(profile, next)
  const before = new Map(previous.books.map((book) => [book.id, book]))
  let applied = false
  for (const book of next.books) {
    const old = before.get(book.id)
    before.delete(book.id)
    if (old === book) continue
    bookSchema.parse(book)
    if (old && (book.sample !== old.sample || book.format !== old.format || book.edition !== old.edition))
      throw new Error('书籍来源已改变')
    if (!old && !book.sample) {
      if (change?.kind !== 'insert' || change.id !== book.id) throw new Error('缺少原书')
      checkFile(change.file)
      applied = true
    }
  }
  for (const removed of before.values()) {
    if (removed.sample) continue
    if (change?.kind !== 'remove' || change.id !== removed.id) throw new Error('缺少书籍删除操作')
    applied = true
  }
  if (change && !applied) throw new Error('书籍操作与档案不匹配')
}
