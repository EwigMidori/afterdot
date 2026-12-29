import { z } from 'zod'
import { bookFormats } from '../../engine/formats'
import { maxFileSize } from '../../engine/limits'
import { type Language, languages } from '../../language/courses'
import { supportsPair, t } from '../../language/pairs'
import { wordSchema } from '../../learning/schema'
import { samples } from '../../samples'
import { classics, classicsByProfile, findClassic } from '../../samples/classics'

const id = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,128}$/)
  .refine((value) => value !== '__proto__', t('无效的书籍 ID', 'Invalid book ID.'))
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
    syncFile: z.boolean().optional(),
    fileBytes: z.int().positive().max(maxFileSize).optional(),
    lastOpenedAt: z.int().nonnegative().optional(),
    addedAt: z.int().nonnegative().optional(),
  })
  .refine(
    (book) =>
      book.sample === undefined
        ? book.edition === undefined
        : book.id === book.sample &&
          book.format === 'txt' &&
          (book.edition === 'complete'
            ? findClassic(book.profile, book.id)?.chapters === book.chapters
            : catalog.some((sample) => sample.id === book.sample && sample.language === book.profile)),
    t('未知的内置书籍', 'Unknown built-in book.'),
  )
export type Book = z.infer<typeof bookSchema>
export const positionSchema = z.object({
  cfi: z.string(),
  progress,
  lastOpenedAt: z.int().nonnegative().optional(),
})
export const bookmarksSchema = z.array(location)
export const readingPatch = z
  .strictObject({
    cfi: z.string().optional(),
    progress: progress.optional(),
    bookmarks: bookmarksSchema.optional(),
    lastOpenedAt: z.int().nonnegative().optional(),
  })
  .refine(
    (data) =>
      data.cfi !== undefined ||
      data.progress !== undefined ||
      data.bookmarks !== undefined ||
      data.lastOpenedAt !== undefined,
    t('阅读数据为空', 'Reading data is empty.'),
  )
export type ReadingPatch = Partial<Pick<Book, 'cfi' | 'progress' | 'bookmarks' | 'lastOpenedAt'>>
const familiar = z.array(z.string().min(1).max(72)).max(30_000)
export const librarySchema = z
  .object({
    books: z.array(bookSchema),
    words: z.array(wordSchema),
    familiar: familiar.default([]),
  })
  .refine(
    (value) => unique(value.books) && unique(value.words),
    t('书籍或词条 ID 重复', 'Duplicate book or vocabulary ID.'),
  )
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
  if (library.books.some((book) => book.profile !== profile))
    throw new Error(t('书籍与语言档案不匹配', 'The book belongs to another language profile.'))
  if (library.words.some((word) => !supportsPair(word.explanationLanguage, profile)))
    throw new Error(
      t('词条与语言档案不匹配', 'This language profile does not support the explanation language.'),
    )
}

export function newLibrary(profile: Language): Library {
  const fullBooks: Book[] = classicsByProfile[profile].map((entry) => ({
    ...entry,
    sample: entry.id,
    profile,
    edition: 'complete',
    format: 'txt',
    progress: 0,
    cfi: '',
    bookmarks: [],
  }))
  const fullIds = new Set(fullBooks.map((item) => item.id))
  const books: Book[] = catalog
    .filter((item) => item.language === profile && !fullIds.has(item.id))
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
  return { books: [...fullBooks, ...books], words: [], familiar: [] }
}

export { maxFileSize }

export function isBookFileSynced(book: Pick<Book, 'syncFile'>): boolean {
  return book.syncFile !== false
}

export class BookFileNotSyncedError extends Error {
  constructor(options?: ErrorOptions) {
    super(
      t(
        '仅同步了阅读记录，导入原书即可续读',
        'Only reading records were synced. Import the original book to continue reading.',
      ),
      options,
    )
    this.name = 'BookFileNotSyncedError'
  }
}

export function checkFile(file: Blob) {
  if (!(file instanceof Blob) || !file.size)
    throw new Error(t('书籍文件缺失或为空', 'The book file is missing or empty.'))
  if (file.size > maxFileSize) throw new Error(t('单本书请控制在 128 MB 以内', 'Choose a book up to 128 MB.'))
}

export function validateRestore(libraries: Record<Language, Library>, files: Map<string, File>) {
  const all = new Set<string>()
  let matched = 0
  const parsed = z.object({ en: librarySchema, ja: librarySchema }).parse(libraries)
  for (const profile of languages.options) {
    const library = parsed[profile]
    validateProfile(profile, library)
    for (const book of library.books) {
      if (all.has(book.id))
        throw new Error(t('书籍 ID 跨档案重复', 'Two language profiles contain the same book ID.'))
      all.add(book.id)
      if (book.sample) continue
      const file = files.get(book.id)
      if (!file) {
        if (!isBookFileSynced(book)) continue
        throw new Error(t('备份缺少原书', 'An original book is missing from the backup.'))
      }
      checkFile(file)
      matched++
    }
  }
  if (matched !== files.size)
    throw new Error(t('备份包含无法匹配的书籍', 'The backup contains an unmatched book.'))
  return parsed
}

export function validateMutation(
  profile: Language,
  previous: Library,
  next: Library,
  change?: FileChange,
  existingFileIds?: ReadonlySet<string>,
) {
  if (previous.familiar !== next.familiar) familiar.parse(next.familiar)
  if (previous.words !== next.words) {
    if (!unique(next.words)) throw new Error(t('词条 ID 重复', 'Duplicate vocabulary ID.'))
    const old = new Set(previous.words)
    for (const word of next.words) {
      if (old.has(word)) continue
      wordSchema.parse(word)
      if (!supportsPair(word.explanationLanguage, profile))
        throw new Error(
          t('词条与语言档案不匹配', 'This language profile does not support the explanation language.'),
        )
    }
  }
  if (previous.books === next.books && !change) return
  if (!unique(next.books)) throw new Error(t('书籍 ID 重复', 'Duplicate book ID.'))
  validateProfile(profile, next)
  const before = new Map(previous.books.map((book) => [book.id, book]))
  let applied = false
  for (const book of next.books) {
    const old = before.get(book.id)
    before.delete(book.id)
    const inserting = !book.sample && change?.kind === 'insert' && change.id === book.id
    if (old === book) {
      if (inserting) {
        if (existingFileIds?.has(book.id))
          throw new Error(t('书籍原文件已存在，无法覆盖', 'The original book file already exists.'))
        checkFile(change.file)
        applied = true
      }
      continue
    }
    bookSchema.parse(book)
    if (old && (book.sample !== old.sample || book.format !== old.format || book.edition !== old.edition))
      throw new Error(t('书籍来源已改变', 'The book source changed.'))
    if (inserting) {
      if (old && existingFileIds?.has(book.id))
        throw new Error(t('书籍原文件已存在，无法覆盖', 'The original book file already exists.'))
      checkFile(change.file)
      applied = true
    } else if (!old && !book.sample) {
      throw new Error(t('缺少原书', 'The original book is missing.'))
    } else if (
      old &&
      !book.sample &&
      isBookFileSynced(book) &&
      existingFileIds !== undefined &&
      !existingFileIds.has(book.id)
    ) {
      throw new Error(
        t('缺少原书，无法恢复文件同步', 'The original book is missing; import it before enabling file sync.'),
      )
    }
  }
  for (const removed of before.values()) {
    if (removed.sample) continue
    if (change?.kind !== 'remove' || change.id !== removed.id)
      throw new Error(t('缺少书籍删除操作', 'Missing book removal request.'))
    applied = true
  }
  if (change && !applied)
    throw new Error(t('书籍操作与档案不匹配', 'The book operation does not match the profile.'))
}
