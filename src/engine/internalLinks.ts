import type { Paginator } from 'foliate-js/paginator.js'
import type { Navigation, ReaderBook } from './book'
import { kindlePosition, localLink } from './references'

export async function resolveInternal(
  book: ReaderBook,
  chapter: string,
  href: string,
): Promise<Navigation | undefined> {
  if (kindlePosition.test(href)) return book.resolvePosition?.(href)
  const { path, id } = localLink(chapter, href)
  const index = book.sections.findIndex((section) => section.id === path)
  if (index < 0) return
  return {
    index,
    anchor: (doc) => (id ? (doc.getElementById(id) ?? doc.getElementsByName(id)[0] ?? 0) : 0),
  }
}

interface Options {
  beforeJump: () => void
  onError: (cause: unknown) => void
}

// Keep a bounded trail for the open book only. Returning by CFI still finds
// the original text after a change in font, flow, or viewport size.
export function internalLinks(book: ReaderBook, renderer: Paginator, { beforeJump, onError }: Options) {
  const history: string[] = []
  let active = true
  let busy = false
  let current = ''

  const navigate = (action: () => Promise<void>) => {
    busy = true
    void action()
      .catch(onError)
      .finally(() => {
        busy = false
      })
  }

  return {
    relocated(cfi: string) {
      current = cfi
    },
    follow(chapter: string, href: string) {
      if (!active || busy) return
      navigate(async () => {
        const origin = current
        const destination = await resolveInternal(book, chapter, href)
        if (!active || current !== origin || !destination || !book.sections[destination.index]?.size) return
        beforeJump()
        await renderer.goTo(destination)
        if (!active || current === origin || !origin) return
        if (current === history.at(-1)) history.pop()
        else {
          history.push(origin)
          if (history.length > 32) history.shift()
        }
      })
    },
    get canReturn() {
      return history.length > 0
    },
    back() {
      if (busy) return true
      const previous = history.at(-1)
      if (!active || !previous) return false
      navigate(async () => {
        const anchor = book.resolveCFI(previous)
        beforeJump()
        await renderer.goTo(anchor)
        history.pop()
      })
      return true
    },
    clear() {
      history.length = 0
    },
    destroy() {
      active = false
    },
  }
}
