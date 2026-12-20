import DOMPurify from 'dompurify'
import { embeddedImage } from './illustrations'
import { deactivateLink } from './references'

// Foliate's iframe enables scripts for touch handling. Sanitize before creating
// its blob URL, when archive-local resources have already become blob URLs.
export function prepareChapter(source: string, kindle = false): string {
  const html = DOMPurify.sanitize(source, {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    ADD_TAGS: ['link'],
    ADD_ATTR: kindle ? ['epub:type', 'aid'] : ['epub:type'],
    FORBID_TAGS: ['base', 'meta', 'form', 'input', 'button', 'iframe', 'object', 'embed', 'foreignObject'],
    FORBID_ATTR: ['srcset', 'target', 'action', 'ping', 'download', 'autofocus'],
    ALLOWED_URI_REGEXP: kindle
      ? /^(?:blob:|[^:]+$|filepos:\d+$|kindle:pos:fid:[0-9a-v]+:off:[0-9a-v]+$)/i
      : /^(?:blob:|[^:#]*(?:#.*)?$)/i,
  })
  if (!html) throw new Error('书中章节解析失败')
  for (const media of html.querySelectorAll('[src]')) {
    const url = media.getAttribute('src') ?? ''
    if (!url.startsWith('blob:') && !(media.localName === 'img' && embeddedImage(url)))
      media.removeAttribute('src')
  }
  for (const link of html.querySelectorAll('link')) {
    if (link.rel !== 'stylesheet' || !link.getAttribute('href')?.startsWith('blob:')) link.remove()
  }
  for (const link of html.querySelectorAll('a,area')) deactivateLink(link, kindle)
  if (kindle) {
    for (const font of html.querySelectorAll('font')) {
      font.removeAttribute('face')
      font.removeAttribute('color')
      font.removeAttribute('size')
    }
    for (const item of html.querySelectorAll('[align="justify" i]')) item.removeAttribute('align')
  }
  const doc = html.ownerDocument
  const policy = doc.createElement('meta')
  policy.httpEquiv = 'Content-Security-Policy'
  policy.content =
    "default-src 'none'; base-uri 'none'; form-action 'none'; style-src 'unsafe-inline' blob:; img-src blob: data:; font-src 'self' blob: data:"
  const head = html.querySelector('head') ?? html.insertBefore(doc.createElement('head'), html.firstChild)
  const encoding = doc.createElement('meta')
  encoding.setAttribute('charset', 'utf-8')
  head.prepend(encoding, policy)
  if (kindle) {
    const style = doc.createElement('style')
    style.textContent = `
      p[align="center" i] { text-align: center !important; }
      p[height][align="center" i]:has(> font) { font-size: 1.3em; line-height: 1.35 !important; }
      blockquote blockquote { margin-inline: 0 !important; }
      p.letter, p.calibre { text-align: start; }
    `
    head.append(style)
  }
  // Some EPUBs put full-page art and a title in a single forced-break heading.
  // A tall inline image plus the heading's top padding can leave an empty column.
  if (html.querySelector('h1 img, h2 img, h3 img')) {
    const style = doc.createElement('style')
    style.textContent = `
      :is(h1,h2,h3):has(img) {
        margin-block-start:0 !important; padding-block-start:0 !important;
      }
      :is(h1,h2,h3) img {
        max-width:min(100%, 42vh) !important;
        vertical-align:top !important;
      }
    `
    head.append(style)
  }
  return `<!DOCTYPE html>${html.outerHTML}`
}
