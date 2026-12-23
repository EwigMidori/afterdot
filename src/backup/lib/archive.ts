import { Zip, ZipPassThrough } from 'fflate'
import { BlobReader, BlobWriter, configure, ZipReader } from 'foliate-js/vendor/zip.js'
import { z } from 'zod'
import { bookFormats, bookMime } from '../../engine/formats'
import { type Book, isBookFileSynced } from '../../library/data'
import {
  BackupError,
  bookPath,
  description,
  limits,
  type Manifest,
  type Preview,
  readManifest,
} from './manifest'

const manifestFile = 'afterdot.json'
const noticeFile = 'README.txt'
const entryInfo = z.object({
  filename: z.string().refine((name) => {
    if (name === manifestFile || name === noticeFile) return true
    const file = /^books\/[A-Za-z0-9_-]{1,128}\.([a-z0-9]+)$/.exec(name)
    return file !== null && bookFormats.safeParse(file[1]).success
  }),
  encrypted: z.literal(false),
  directory: z.literal(false),
  compressionMethod: z.literal(0),
  compressedSize: z.int().positive(),
  uncompressedSize: z.int().positive(),
  offset: z.int().nonnegative(),
})
type Entry = Awaited<ReturnType<ZipReader['getEntries']>>[number]
type BookReader = (book: Book) => Promise<File | null>
type BookValidator = (file: File) => Promise<unknown>
export interface PackArchiveOptions {
  includeUnsyncedFiles?: boolean
}

function allBooks(info: Manifest) {
  return [...info.libraries.en.books, ...info.libraries.ja.books]
}

// Store entries verbatim. EPUBs are already ZIP containers. This also allows a
// strict size bound per member before any untrusted content reaches the reader.
export async function packArchive(
  info: Manifest,
  read: BookReader,
  options: PackArchiveOptions = {},
): Promise<Blob> {
  const includeUnsyncedFiles = options.includeUnsyncedFiles ?? true
  const parts: Blob[] = []
  let size = 0
  let final = false
  const zip = new Zip((error, data, done) => {
    if (error) throw new BackupError('source', { cause: error })
    size += data.byteLength
    if (size > limits.archive) throw new BackupError('size')
    parts.push(new Blob([data]))
    final = done
  })
  const write = async (path: string, source: Blob, max: number) => {
    if (!source.size) throw new BackupError('source')
    if (source.size > max || source.size + size > limits.archive) throw new BackupError('size')
    const item = new ZipPassThrough(path)
    zip.add(item)
    const slice = 1024 * 1024
    for (let i = 0; i < source.size; i += slice) {
      const data = await source.slice(i, i + slice).arrayBuffer()
      item.push(new Uint8Array(data), i + slice >= source.size)
    }
  }
  try {
    await write(manifestFile, new Blob([JSON.stringify({ ...info, version: 2 }, null, 2)]), limits.manifest)
    await write(noticeFile, new Blob([description]), 16 * 1024)
    for (const book of allBooks(info)) {
      if (!includeUnsyncedFiles && !book.sample && !isBookFileSynced(book)) continue
      const file = await read(book)
      if (file === null) {
        if (!book.sample && !isBookFileSynced(book)) continue
        throw new BackupError('source')
      }
      await write(bookPath(book), file, limits.book)
    }
    zip.end()
    if (!final) throw new BackupError('source')
    return new Blob(parts, { type: 'application/zip' })
  } catch (cause) {
    zip.terminate()
    throw cause
  }
}

// This version writes one disk, no ZIP64 and no comment. Bound the directory
// before zip.js allocates its entry list, even if the source lies about sizes.
async function inspectDirectory(file: Blob) {
  if (file.size > limits.archive) throw new BackupError('size')
  if (file.size < 22) throw new BackupError('archive')
  const tail = new DataView(await file.slice(-22).arrayBuffer())
  const count = tail.getUint16(10, true)
  const length = tail.getUint32(12, true)
  const offset = tail.getUint32(16, true)
  if (
    tail.getUint32(0, true) !== 0x06054b50 ||
    tail.getUint32(4, true) !== 0 ||
    tail.getUint16(20, true) !== 0 ||
    tail.getUint16(8, true) !== count ||
    count < 2 ||
    count > limits.entries ||
    length > count * 256 ||
    length < count * 46 ||
    offset + length !== file.size - 22
  )
    throw new BackupError('archive')
  return { count, offset }
}

function members(entries: Entry[], end: number) {
  const files = new Map<string, Entry>()
  let previousEnd = 0
  for (const item of entries) {
    const { filename, compressedSize, uncompressedSize, offset } = entryInfo.parse(item)
    if (files.has(filename) || compressedSize !== uncompressedSize || offset < previousEnd)
      throw new BackupError('archive')
    const max =
      filename === manifestFile ? limits.manifest : filename === noticeFile ? 16 * 1024 : limits.book
    if (uncompressedSize > max) throw new BackupError('size')
    previousEnd = offset + 30 + filename.length + uncompressedSize
    if (previousEnd > end) throw new BackupError('archive')
    files.set(filename, item)
  }
  return files
}

async function extract(files: Map<string, Entry>, filename: string) {
  const item = files.get(filename)
  if (!item) throw new BackupError('archive')
  const data = await item.getData(new BlobWriter())
  if (data.size !== item.uncompressedSize) throw new BackupError('archive')
  return data
}

export async function unpackArchive(archive: Blob, validate: BookValidator): Promise<Preview> {
  try {
    const directory = await inspectDirectory(archive)
    configure({ useWebWorkers: false })
    const reader = new ZipReader(new BlobReader(archive))
    try {
      const entries = await reader.getEntries()
      if (entries.length !== directory.count) throw new BackupError('archive')
      const contents = members(entries, directory.offset)
      const raw = await extract(contents, manifestFile)
      const json = new TextDecoder('utf-8', { fatal: true }).decode(await raw.arrayBuffer())
      const info = readManifest(JSON.parse(json))
      const titles = allBooks(info)
      if (!contents.has(noticeFile)) throw new BackupError('archive')
      const presentBooks: Book[] = []
      for (const book of titles) {
        if (contents.has(bookPath(book))) {
          presentBooks.push(book)
        } else if (book.sample || isBookFileSynced(book)) {
          throw new BackupError('archive')
        }
      }
      if (presentBooks.length + 2 !== entries.length) throw new BackupError('archive')
      const files = new Map<string, File>()
      for (const book of presentBooks) {
        const content = await extract(contents, bookPath(book))
        const type = bookMime(book.format)
        const file = new File([content], `${book.id}.${book.format}`, { type })
        await validate(file)
        if (!book.sample) files.set(book.id, file)
      }
      return { info, files }
    } finally {
      if ('close' in reader && typeof reader.close === 'function') await reader.close()
    }
  } catch (cause) {
    if (cause instanceof BackupError) throw cause
    throw new BackupError('archive', { cause })
  }
}
