import DOMPurify from 'dompurify'
import { isChapterElement } from './chapterTarget'
import { raster } from './cover'

export type BookReference = {
  label: string
} & ({ kind: 'note'; read(): Promise<string> } | { kind: 'plate'; read(): Promise<Blob> })

type LoadChapter = (path: string) => Promise<string> | null
type LoadImage = (path: string) => Promise<Blob> | null
type ShowReference = (reference: BookReference) => void
const marker = 'data-afterdot-note'
const plate = 'data-afterdot-plate'
const internal = 'data-afterdot-link'
const referenceSelector = `a[${marker}],a[${plate}],a[${internal}]`
const directImage = /\.(?:png|jpe?g|gif|webp)$/iu
const noteId = /^(?:(?:end|foot)?note|fn|en)[_:.-]?\d/iu
const inline = 'a, span, sup, sub, em, strong, i, b, small, big'

function epubType(element: Element, token: string) {
  return element.getAttribute('epub:type')?.split(/\s+/u).includes(token)
}

// Preserve a reference as inert data. No book link ever becomes a browser navigation.
export const kindlePosition = /^(?:filepos:\d+|kindle:pos:fid:[0-9a-v]+:off:[0-9a-v]+)$/iu

export function deactivateLink(link: Element, kindle = false) {
  const href = link.getAttribute('href')?.trim()
  link.removeAttribute('href')
  link.removeAttributeNS('http://www.w3.org/1999/xlink', 'href')
  link.removeAttribute(marker)
  link.removeAttribute(plate)
  link.removeAttribute(internal)
  if (!href || link.localName !== 'a' || href.length > 2048) return
  const position = kindle && kindlePosition.test(href)
  if (!position && (/^[^#]*:|\\|^\/\/|\p{Control}/u.test(href) || (kindle && !href.startsWith('#')))) return
  const fragment = href.split('#')[1]
  const illustration = !kindle && (directImage.test(href) || link.getAttribute('title') === 'linked image')
  const note =
    !link.matches('[role="doc-backlink"]') &&
    !epubType(link, 'backlink') &&
    (epubType(link, 'noteref') ||
      link.matches('[role="doc-noteref"], .fnanchor, .noteref') ||
      (position && /^\s*(?:\[\d+\]|\{\d+\}|[*†‡]+)\s*$/u.test(link.textContent ?? '')) ||
      noteId.test(fragment ?? '') ||
      ((position || fragment) && (link.closest('sup') || link.querySelector('sup'))))
  link.setAttribute('tabindex', '0')
  if (!illustration && !note) {
    link.setAttribute(internal, href)
    link.setAttribute('role', 'link')
    return
  }
  link.setAttribute(illustration ? plate : marker, href)
  link.setAttribute('role', 'button')
  link.setAttribute('aria-haspopup', 'dialog')
  link.setAttribute('aria-label', `${illustration ? '插图' : '脚注'} ${link.textContent?.trim() ?? ''}`)
}

export function noteText(target: Element) {
  let block = target
  while (block.matches(inline) && block.parentElement && !block.parentElement.matches('body'))
    block = block.parentElement
  if (block.matches(inline) && block.nextElementSibling) block = block.nextElementSibling
  const blocks = [block]
  // Gutenberg's long notes can span several paragraphs and verse. Stop before
  // the next numbered reference, even when its class matches this paragraph.
  if (block.matches('p.footnote')) {
    for (let next = block.nextElementSibling; next; next = next.nextElementSibling) {
      if (!next.matches('p.footnote,p.poem') || next.querySelector('a[id],a[name]')) break
      blocks.push(next)
    }
  }
  return blocks
    .map((part) => {
      const slot = part.ownerDocument.implementation.createHTMLDocument().body
      slot.append(slot.ownerDocument.importNode(part, true))
      for (const item of slot.querySelectorAll('style, script, [role="doc-backlink"]')) item.remove()
      for (const link of slot.querySelectorAll('a')) if (epubType(link, 'backlink')) link.remove()
      for (const item of slot.querySelectorAll('p,li,br')) item.after('\u2028')
      return slot.textContent
        ?.replace(/[\t\r\n ]+/gu, ' ')
        .replace(/ *\u2028 */gu, '\n')
        .trim()
    })
    .filter(Boolean)
    .join('\n\n')
}

export function localLink(chapter: string, href: string) {
  const base = new URL(chapter, 'https://book.invalid/')
  const url = new URL(href, base)
  if (url.origin !== base.origin) throw new Error('书外链接')
  return { path: decodeURI(url.pathname.slice(1)), id: decodeURIComponent(url.hash.slice(1)) }
}

async function loadDocument(path: string, load: LoadChapter) {
  const raw = await load(path)
  if (!raw) throw new Error('书内文件缺失')
  const root = DOMPurify.sanitize(raw, {
    WHOLE_DOCUMENT: true,
    RETURN_DOM: true,
    ADD_ATTR: ['epub:type'],
  })
  if (!root) throw new Error('文件为空')
  return root.ownerDocument
}

// Some editions store several hundred illustrations as separate XHTML plates.
// Resolve and decode only the selected one, without navigating the main spine.
async function readPlate(chapter: string, href: string, load: LoadChapter, image: LoadImage) {
  let { path } = localLink(chapter, href)
  if (!directImage.test(path)) {
    const wrapper = await loadDocument(path, load)
    const src = wrapper.querySelector('img')?.getAttribute('src')
    if (!src) throw new Error('图版缺少插图')
    path = localLink(path, src).path
  }
  const blob = await image(path)
  if (!blob || !(await raster(blob))) throw new Error('插图无法读取')
  return blob
}

async function readNote(doc: Document, chapter: string, href: string, load: LoadChapter) {
  const { id, path } = localLink(chapter, href)
  const content = path === chapter ? doc : await loadDocument(path, load)
  const target = content.getElementById(id) ?? content.getElementsByName(id)[0]
  const text = target && noteText(target)
  if (!text) throw new Error('缺少脚注内容')
  return text
}

function tappedReference(doc: Document, event: MouseEvent | KeyboardEvent) {
  const target = event.target
  if (!isChapterElement(target)) return
  const link = target.closest(referenceSelector)
  if (link || !('clientX' in event)) return link
  // WebView can retarget a small superscript to the surrounding paragraph.
  // Accept its text caret only if the finger is also inside the marker bounds.
  const { clientX: x, clientY: y } = event
  const caret =
    doc.caretPositionFromPoint?.(x, y)?.offsetNode ?? doc.caretRangeFromPoint?.(x, y)?.startContainer
  const near = caret?.parentElement?.closest(referenceSelector)
  if (!near) return
  for (const rect of (near.querySelector('sup') ?? near).getClientRects())
    if (Math.max(rect.left - x, x - rect.right, rect.top - y, y - rect.bottom) <= 4) return near
}

export function references(load: LoadChapter, image: LoadImage) {
  return bindReferences(
    (doc, chapter, href) => readNote(doc, chapter, href, load),
    (chapter, src) => readPlate(chapter, src, load, image),
  )
}

export function bindReferences(
  note: (doc: Document, chapter: string, href: string) => Promise<string>,
  plateImage?: (chapter: string, src: string) => Promise<Blob>,
) {
  return (
    doc: Document,
    chapter: string,
    show: ShowReference | undefined,
    follow?: (href: string) => void,
  ) => {
    const host = doc.defaultView?.frameElement?.ownerDocument.defaultView
    let scheduled: number | undefined
    let press: PointerEvent | undefined
    let dragged = false
    const start = (event: PointerEvent) => {
      press = event
      dragged = event.button !== 0 || !event.isPrimary
    }
    const track = (event: PointerEvent) => {
      if (
        press &&
        (event.type === 'pointercancel' ||
          Math.hypot(press.clientX - event.clientX, press.clientY - event.clientY) > 9)
      )
        dragged = true
      if (event.type !== 'pointermove') press = undefined
    }
    const activate = (event: MouseEvent | KeyboardEvent) => {
      if (event.defaultPrevented) return
      if ('key' in event && (event.repeat || (event.key !== 'Enter' && event.key !== ' '))) return
      if ('button' in event && (event.button !== 0 || dragged || doc.getSelection()?.type === 'Range')) return
      const link = tappedReference(doc, event)
      if (!link) return
      if (event.cancelable) event.preventDefault()
      event.stopImmediatePropagation()
      const destination = link.getAttribute(internal)
      if (destination) {
        // Foliate schedules an anchor on the focused link in the next host
        // frame. Follow it afterwards so a same-chapter jump stays put.
        if (!host?.requestAnimationFrame) follow?.(destination)
        else if (scheduled === undefined)
          scheduled = host.requestAnimationFrame(() => {
            scheduled = undefined
            follow?.(destination)
          })
        return
      }
      if (!show) return
      const label = link.textContent?.trim() ?? ''
      const src = link.getAttribute(plate)
      if (src && plateImage) {
        show({ kind: 'plate', label, read: () => plateImage(chapter, src) })
        return
      }
      const href = link.getAttribute(marker)
      if (!href) return
      show({
        kind: 'note',
        label,
        async read() {
          const text = await note(doc, chapter, href)
          return label && text.startsWith(label) && /^[\s.]/u.test(text.slice(label.length))
            ? text.slice(label.length).replace(/^\.?\s*/u, '')
            : text
        },
      })
    }
    doc.addEventListener('pointerdown', start)
    doc.addEventListener('pointermove', track)
    doc.addEventListener('pointercancel', track)
    doc.addEventListener('pointerup', track)
    doc.addEventListener('click', activate)
    doc.addEventListener('keydown', activate)
    return () => {
      if (scheduled !== undefined) host?.cancelAnimationFrame(scheduled)
      doc.removeEventListener('pointerdown', start)
      doc.removeEventListener('pointermove', track)
      doc.removeEventListener('pointercancel', track)
      doc.removeEventListener('pointerup', track)
      doc.removeEventListener('click', activate)
      doc.removeEventListener('keydown', activate)
    }
  }
}
