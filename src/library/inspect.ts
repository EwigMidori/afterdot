import { openBook } from '../engine/formats'
import { maxFileSize } from '../engine/limits'
import { describeBook, readCover } from '../engine/metadata'

export interface BookInspection {
  title?: string
  author?: string
  cover?: string
  chapters?: number
}

export async function inspectBook(file: File, options: { cover?: boolean } = {}): Promise<BookInspection> {
  if (!file.size) throw new Error('文件是空的')
  if (file.size > maxFileSize) throw new Error('每本书最多 128 MB，请选择较小的文件。')
  const book = await openBook(file)
  try {
    if (!book.sections.some((item) => item.linear !== 'no' && item.size > 0))
      throw new Error('书籍未包含可读章节')
    const info = describeBook(book)
    const cover = options.cover === false ? undefined : await readCover(book)
    return cover ? { ...info, cover } : info
  } finally {
    book.destroy()
  }
}
