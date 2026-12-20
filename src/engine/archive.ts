import {
  BlobReader,
  BlobWriter,
  configure,
  type Entry,
  TextWriter,
  ZipReader,
} from 'foliate-js/vendor/zip.js'
import { BookFormatError } from './book'
import { maxFileSize } from './limits'

const LIMIT = { entry: 32 * 1024 * 1024, expanded: 512 * 1024 * 1024, count: 16000 }
const invalidPath = /(?:^|\/)\.{1,2}(?:\/|$)|^\/|^[a-z]:|\\|\p{Control}/iu

export async function epubArchive(source: File) {
  if (source.size > maxFileSize) throw new BookFormatError('每本书最多 128 MB。')
  configure({ useWebWorkers: false })
  const reader = new ZipReader(new BlobReader(source))
  const entries = new Map<string, Entry>()
  let total = 0
  let count = 0
  for await (const entry of reader.getEntriesGenerator()) {
    if (++count > LIMIT.count) throw new BookFormatError('EPUB 内文件数量过多。')
    if (entry.directory) continue
    if (entry.encrypted) throw new BookFormatError('请导入未加密的 EPUB 书籍。')
    const { filename, uncompressedSize: size, compressedSize } = entry
    if (!filename || filename.length > 2048 || invalidPath.test(filename) || entries.has(filename))
      throw new BookFormatError('EPUB 文件目录异常，请检查原书。')
    if (
      !Number.isSafeInteger(size) ||
      size < 0 ||
      !Number.isSafeInteger(compressedSize) ||
      compressedSize < 0 ||
      compressedSize > source.size
    )
      throw new BookFormatError('EPUB 内文件大小异常。')
    if (size > LIMIT.entry) throw new BookFormatError('书内单项资源超过 32 MB。')
    total += size
    if (total > LIMIT.expanded) throw new BookFormatError('EPUB 解压后的大小超过 512 MB。')
    entries.set(filename, entry)
  }
  if (!entries.has('META-INF/container.xml')) throw new BookFormatError('未找到 EPUB 目录文件。')
  return {
    has: (name: string) => entries.has(name),
    loadText: (name: string) => entries.get(name)?.getData(new TextWriter()) ?? null,
    loadBlob: (name: string) => entries.get(name)?.getData(new BlobWriter()) ?? null,
    getSize: (name: string) => entries.get(name)?.uncompressedSize ?? 0,
  }
}
