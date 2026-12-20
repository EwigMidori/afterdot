import DOMPurify from 'dompurify'
import { EPUB } from 'foliate-js/epub.js'
import { epubArchive } from './archive'
import { BookFormatError, type ReaderBook } from './book'
import { prepareChapter } from './chapter'
import { svgReferences } from './illustrations'
import { references } from './references'
import { verifySpine } from './spine'

export { prepareChapter } from './chapter'

const chapterTypes = new Set(['application/xhtml+xml', 'text/html', 'image/svg+xml'])

function secureResources(target: EventTarget) {
  target.addEventListener('load', (event) => {
    if (event instanceof CustomEvent && event.detail.isScript) event.detail.allow = false
  })
  target.addEventListener('data', (event) => {
    if (!(event instanceof CustomEvent) || !chapterTypes.has(event.detail.type)) return
    const { detail } = event
    const svg = detail.type === 'image/svg+xml'
    // Exceptions in an EventTarget listener never reach the dispatching loader.
    // Foliate awaits detail.data so a filter failure must reject that Promise.
    detail.data = Promise.resolve<unknown>(detail.data).then((data) => {
      if (typeof data !== 'string') throw new Error('章节内容格式有误')
      return svg ? DOMPurify.sanitize(data, { USE_PROFILES: { svg: true } }) : prepareChapter(data)
    })
    if (!svg) detail.type = 'text/html'
  })
}

export async function readEpub(source: File): Promise<ReaderBook> {
  let opened: ReaderBook | undefined
  try {
    const archive = await epubArchive(source)
    const book = await new EPUB({
      ...archive,
      loadText: (name) => archive.loadText(name)?.then(svgReferences) ?? null,
    }).init()
    opened = book
    secureResources(book.transformTarget)
    await verifySpine(book, book.resources.manifest, archive)
    const media = new Map(book.resources.manifest.map((item) => [item.href, item.mediaType]))
    book.bindReferences = references(
      (path) =>
        ['application/xhtml+xml', 'text/html'].includes(media.get(path) ?? '')
          ? archive.loadText(path)
          : null,
      (path) => (media.get(path)?.startsWith('image/') ? archive.loadBlob(path) : null),
    )
    return book
  } catch (cause) {
    opened?.destroy()
    if (cause instanceof BookFormatError) throw cause
    throw new BookFormatError('无法读取 EPUB 文件，请确认文件完整且未加密。', { cause })
  }
}
