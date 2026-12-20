import { z } from 'zod'
import type { ContentsEntry, ReaderBook } from './book'
import { coverThumbnail } from './cover'

const localized = z.union([z.string(), z.record(z.string(), z.string())])
const contributor = z.union([z.object({ name: localized }), localized])
const fields = z
  .object({
    title: localized.optional().catch(undefined),
    author: z
      .union([contributor, z.array(contributor)])
      .optional()
      .catch(undefined),
  })
  .catch({})

function display(value: z.infer<typeof localized> | undefined) {
  const text = typeof value === 'string' ? value : Object.values(value ?? {}).find((option) => option.trim())
  return text?.replace(/\s+/gu, ' ').trim().slice(0, 250) || undefined
}

function chapters(toc: ContentsEntry[]): number {
  return toc.reduce((total, entry) => total + Number(Boolean(entry.href)) + chapters(entry.subitems ?? []), 0)
}

export function describeBook(book: ReaderBook) {
  const metadata = fields.parse(book.metadata)
  const contributors = Array.isArray(metadata.author) ? metadata.author : [metadata.author]
  const author =
    contributors
      .map((item) => display(typeof item === 'object' && 'name' in item ? item.name : item))
      .filter(Boolean)
      .join('、')
      .slice(0, 250) || undefined
  return {
    title: display(metadata.title),
    author,
    chapters: chapters(book.toc ?? []) || book.sections.filter((section) => section.linear !== 'no').length,
  }
}

export async function readCover(book: ReaderBook) {
  if (!book.getCover || typeof document === 'undefined') return
  try {
    return await coverThumbnail(await book.getCover(), document)
  } catch {
    // Invalid or unsupported artwork should fall back to the standard cover.
    return undefined
  }
}
