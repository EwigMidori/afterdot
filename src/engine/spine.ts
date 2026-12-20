import DOMPurify from 'dompurify'
import { BookFormatError, type ReaderBook } from './book'
import { readableContents } from './contents'
import { embeddedImage } from './illustrations'

type Source = Awaited<ReturnType<typeof import('./archive').epubArchive>>
const contentTypes = new Set(['application/xhtml+xml', 'text/html'])
type Media = { href: string; mediaType: string }

function hasIllustration(body: Element, path: string, archive: Source) {
  const parent = new URL(path, 'https://book.invalid/')
  for (const image of body.querySelectorAll('img,svg image')) {
    const href = image.getAttribute('src') ?? image.getAttribute('href') ?? image.getAttribute('xlink:href')
    if (href && image.localName === 'img' && embeddedImage(href)) return true
    if (!href || !URL.canParse(href, parent)) continue
    const url = new URL(href, parent)
    if (url.origin !== parent.origin) continue
    try {
      if (archive.getSize(decodeURI(url.pathname.slice(1)))) return true
    } catch (error) {
      if (!(error instanceof URIError)) throw error
    }
  }
  return Boolean(body.querySelector('svg path,svg rect,svg circle'))
}

function visibleContent(source: string, name: string, archive: Source) {
  const root = DOMPurify.sanitize(source, {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    FORBID_TAGS: ['script', 'style', 'iframe', 'object', 'form', 'noscript', 'template', 'audio', 'video'],
  })
  const body = root?.querySelector('body')
  if (!body || body.hidden || body.getAttribute('aria-hidden') === 'true') return false
  for (const node of body.querySelectorAll('[hidden],[aria-hidden="true"]')) node.remove()
  return Boolean(body.textContent?.replace(/[\s\u200B\uFEFF]/gu, '')) || hasIllustration(body, name, archive)
}

function readable(source: string, name: string, archive: Source) {
  // A book may package the entire novel as its first chapter. A positive
  // visibility probe can stop early. Rendering always cleans the entire document.
  const intro = source.slice(0, 8192)
  if (intro.length < source.length && /<body[\s>]/iu.test(intro) && visibleContent(intro, name, archive))
    return true
  return visibleContent(source, name, archive)
}

function validContents(book: ReaderBook) {
  const toc = readableContents(book.toc ?? [], (href) => {
    const target = book.resolveHref(href)
    return !!target && book.sections[target.index].linear !== 'no'
  })
  if (!toc.length) {
    for (const section of book.sections) {
      if (section.linear !== 'no') toc.push({ href: section.id, label: `第 ${toc.length + 1} 节` })
    }
  }
  return toc
}

export async function verifySpine(book: ReaderBook, manifest: Media[], archive: Source) {
  const media = new Map(manifest.map((item) => [item.href, item.mediaType]))
  let found = false
  for (const section of book.sections) {
    if (section.linear === 'no') continue
    const type = media.get(section.id)
    if (!type || !contentTypes.has(type))
      throw new BookFormatError('当前仅支持以 HTML 或 XHTML 为正文的 EPUB。')
    if (!archive.has(section.id)) throw new BookFormatError('EPUB 缺少正文文件，请检查原书。')
    if (!section.size) {
      section.linear = 'no'
      continue
    }
    if (found) continue
    const source = await archive.loadText(section.id)
    if (source && readable(source, section.id, archive)) found = true
    else section.linear = 'no'
  }
  if (!found) throw new BookFormatError('书籍未包含可读章节。')
  const resolve = book.resolveHref.bind(book)
  book.resolveHref = (href) => {
    try {
      const target = resolve(href)
      return target && book.sections[target.index] ? target : null
    } catch {
      // Some exports contain incomplete URL escapes in a single table-of-contents link.
      return null
    }
  }
  book.toc = validContents(book)
}
