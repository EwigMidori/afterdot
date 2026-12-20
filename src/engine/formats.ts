import { z } from 'zod'
import type { ReaderBook } from './book'

export const bookFormats = z.enum(['epub', 'txt', 'mobi', 'azw3'])
export type BookFormat = z.infer<typeof bookFormats>

interface BookFormatAdapter {
  mime: string
  open(source: File): Promise<ReaderBook>
}

const openKindle = async (source: File) => (await import('./mobi')).readMobi(source)

const adapters = {
  epub: {
    mime: 'application/epub+zip',
    open: async (source) => (await import('./epub')).readEpub(source),
  },
  txt: {
    mime: 'text/plain',
    open: async (source) => (await import('./text')).readTextBook(source),
  },
  mobi: { mime: 'application/x-mobipocket-ebook', open: openKindle },
  azw3: { mime: 'application/vnd.amazon.ebook', open: openKindle },
} satisfies Record<BookFormat, BookFormatAdapter>

export const formatLabels = bookFormats.options.map((format) => format.toUpperCase())
export const bookFileAccept = bookFormats.options
  .flatMap((format) => [`.${format}`, bookMime(format)])
  .join(',')

export function bookMime(format: BookFormat): string {
  return adapters[format].mime
}

// Some document providers label Kindle files as generic binary data. Select
// the adapter by suffix, then let its parser validate the actual file.
export function bookFormat(name: string): BookFormat | undefined {
  const dot = name.lastIndexOf('.')
  if (dot < 0) return
  return bookFormats.safeParse(name.slice(dot + 1).toLowerCase()).data
}

export function requireBookFormat(name: string): BookFormat {
  const format = bookFormat(name)
  if (!format) throw new Error(`请选择 ${formatLabels.join('、')} 格式的书籍。`)
  return format
}

export async function openBook(source: File): Promise<ReaderBook> {
  return adapters[requireBookFormat(source.name)].open(source)
}
