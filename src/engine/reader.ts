import { fromRange, joinIndir } from 'foliate-js/epubcfi.js'
import { Paginator } from 'foliate-js/paginator.js'
import { SectionProgress, TOCProgress } from 'foliate-js/progress.js'
import type { Typography } from '../appearance/typography'
import type { ContentsEntry, Navigation } from './book'
import { tableOfContents } from './contents'
import { openBook } from './formats'
import { internalLinks } from './internalLinks'
import { pageState } from './pageState'
import type { BookReference } from './references'
import { bindPageSwipe } from './scroll/pageSwipe'
import { trackScroll } from './trackScroll'
import { bindTypesetting } from './typesetting'

export interface ReaderStyle extends Partial<Typography> {
  fontSize: number
  flow: 'paginated' | 'scrolled'
  background: string
  foreground: string
  fontFamily: string
  fontCss?: string
  rubyInset?: number
  lineHeight: number
}

export interface ReaderLocation {
  progress: number
  cfi: string
  chapter: string
  href?: string
  atStart?: boolean
  atEnd?: boolean
}

export interface ReaderSession {
  readonly canReturn: boolean
  returnFromLink(): boolean
  prev(): void
  next(): void
  scrollStep?(px: number): 'scrolled' | 'next-section' | 'at-end'
  goTo(target: string | number): void
  chapterAt: (fraction: number) => string
  setStyle(style: ReaderStyle): void
  destroy(): void
  toc: { label: string; href: string }[]
  outline: ContentsEntry[]
}

export interface ReaderOptions {
  style: ReaderStyle
  initialCfi?: string
  onLocation(location: ReaderLocation): void
  onViewport?(visible: Range): void
  onDocument(doc: Document): void
  onReference?(reference: BookReference): void
  onLink?(): void
  onTurn?: () => void
  canScrollChapter?(): boolean
  onError(error: Error): void
  signal: AbortSignal
}

const shadowRoots = new WeakMap<ChapterPaginator, ShadowRoot>()

// ResizeObserver may fire while the iframe is still loading its blob. Foliate
// lays out the initial page in its load handler. Only resize that same document.
class ChapterPaginator extends Paginator {
  private loaded?: Document

  constructor() {
    super()
    this.addEventListener('load', (event) => {
      if (event instanceof CustomEvent) this.loaded = event.detail.doc
    })
  }

  override attachShadow(init: ShadowRootInit) {
    const root = super.attachShadow(init)
    shadowRoots.set(this, root)
    return root
  }

  scrollContainer(): HTMLElement | null {
    const el = shadowRoots.get(this)?.querySelector('#container')
    return el instanceof HTMLElement ? el : null
  }

  override render() {
    const doc = this.getContents()[0]?.doc
    if (doc?.body && doc === this.loaded) super.render()
  }
}

const elementName = 'sl-chapter-paginator'
if (!customElements.get(elementName)) customElements.define(elementName, ChapterPaginator)

function relocation(event: Event) {
  if (!(event instanceof CustomEvent)) return
  const { index, range, fraction, size } = event.detail
  if (typeof index !== 'number' || !Number.isFinite(fraction) || !range) return
  return { index, range, fraction, size, reason: event.detail.reason }
}

export async function mountReader(
  container: HTMLElement,
  source: File,
  options: ReaderOptions,
): Promise<ReaderSession> {
  const { signal, onDocument, onLocation, onError } = options
  signal.throwIfAborted()
  const book = await openBook(source)
  if (!book.sections.some((section) => section.linear !== 'no' && section.size > 0) || signal.aborted) {
    book.destroy()
    signal.throwIfAborted()
    throw new Error('书籍未包含可读章节')
  }

  const progress = new SectionProgress(book.sections, 1500, 1600)
  const headings = new TOCProgress()
  const { toc, outline, chapters } = tableOfContents(book)
  await headings.init({
    toc,
    ids: book.sections.map((section) => section.id),
    splitHref: book.splitTOCHref.bind(book),
    getFragment: book.getTOCFragment.bind(book),
  })

  const renderer = document.createElement(elementName)
  if (!(renderer instanceof ChapterPaginator)) throw new Error('阅读内核加载失败')
  const pages = pageState(book.sections, progress, renderer)
  const reduced = container.ownerDocument.defaultView?.matchMedia?.('(prefers-reduced-motion: reduce)')
  const animate = () => renderer.toggleAttribute('animated', !reduced?.matches)
  animate()
  reduced?.addEventListener('change', animate)
  renderer.open(book)
  let disposed = false
  let current = 0
  let previousFraction = 0
  let selectedHeading: { index: number; entry: ContentsEntry } | undefined
  const report = (cause: unknown) => {
    if (disposed || signal.aborted) return
    const error = new Error('章节打开失败，请尝试从目录重新选择章节。', { cause })
    onError(error)
  }
  const layout = bindTypesetting(renderer, options.style, report)
  const links = internalLinks(book, renderer, {
    beforeJump: () => {
      selectedHeading = undefined
      options.onLink?.()
    },
    onError: report,
  })
  const stopTracking = trackScroll(renderer, report, book.sections, options.canScrollChapter)
  const swipes = bindPageSwipe(container, renderer, options.canScrollChapter)
  let unbindReferences: (() => void) | undefined
  const destroy = () => {
    if (disposed) return
    disposed = true
    signal.removeEventListener('abort', destroy)
    stopTracking()
    links.destroy()
    swipes.destroy()
    layout.destroy()
    unbindReferences?.()
    reduced?.removeEventListener('change', animate)
    if (renderer.getContents().length) renderer.destroy()
    renderer.remove()
    book.destroy()
  }
  renderer.addEventListener('load', (event) => {
    if (disposed || signal.aborted || !(event instanceof CustomEvent)) return
    unbindReferences?.()
    const { doc, index } = event.detail
    layout.attach(doc)
    if (book.bindReferences) {
      const chapter = book.sections[index].id
      unbindReferences = book.bindReferences(doc, chapter, options.onReference, (href) =>
        links.follow(chapter, href),
      )
    }
    onDocument(doc)
    swipes.bindChapter(doc)
  })
  renderer.addEventListener('relocate', (event) => {
    const detail = relocation(event)
    if (!detail || disposed || signal.aborted) return
    const { index, range, fraction, size } = detail
    const section = book.sections[index]
    if (!section) return
    if (!renderer.scrolled && (fraction < 0 || (fraction >= 1 && size))) return
    layout.relocate(detail.reason, range, fraction)
    if (
      (index !== current || Math.abs(previousFraction - fraction) > 1e-6) &&
      (detail.reason === 'snap' || detail.reason === 'page' || detail.reason === 'scroll')
    ) {
      selectedHeading = undefined
      options.onTurn?.()
    }
    current = index
    previousFraction = fraction
    options.onViewport?.(range)
    // Multiple short chapters can share one page. Keep the reader's explicit
    // choice until the page changes, even when another heading is also visible.
    if (selectedHeading?.index !== index) selectedHeading = undefined
    const heading = selectedHeading?.entry ?? headings.getProgress(index, range) ?? toc[index]
    const cfi = joinIndir(section.cfi, fromRange(range))
    links.relocated(cfi)
    onLocation({
      ...pages.position(index, fraction, size),
      chapter: heading?.label ?? '正文',
      href: heading?.href,
      cfi,
    })
  })

  const resolve = (target: string | number): Navigation | null => {
    if (typeof target === 'number') {
      return pages.jump(target)
    }
    return target.startsWith('epubcfi(') ? book.resolveCFI(target) : book.resolveHref(target)
  }
  const jump = async (target: string | number) => {
    const navigation = resolve(target)
    if (!navigation || !book.sections[navigation.index]) throw new Error('阅读位置无效')
    const entry = typeof target === 'string' ? toc.find((item) => item.href === target) : undefined
    selectedHeading = entry ? { index: navigation.index, entry } : undefined
    await renderer.goTo(navigation)
  }
  let advancingSection = false
  const turn = (direction: 'next' | 'prev') => {
    if (disposed) return
    if (renderer.scrolled) {
      const atFirst = renderer.start === 0 && current === book.sections.findIndex((s) => s.linear !== 'no')
      const atLast =
        renderer.end >= renderer.viewSize - 2 &&
        current === book.sections.findLastIndex((s) => s.linear !== 'no')
      if (direction === 'prev' ? atFirst : atLast) return
    }
    void renderer[direction]().catch(report)
  }
  const scrollStep = (px: number): 'scrolled' | 'next-section' | 'at-end' => {
    if (disposed || !renderer.scrolled) return 'scrolled'
    const lastLinear = book.sections.findLastIndex((s) => s.linear !== 'no')
    const scroller = renderer.scrollContainer()
    if (!scroller) return 'scrolled'
    const atBottom = scroller.scrollTop + scroller.clientHeight >= scroller.scrollHeight - 2
    if (atBottom) {
      if (current >= lastLinear) return 'at-end'
      if (advancingSection) return 'scrolled'
      advancingSection = true
      void renderer
        .next()
        .catch(report)
        .finally(() => {
          advancingSection = false
        })
      return 'next-section'
    }
    scroller.scrollTop += px
    return 'scrolled'
  }
  try {
    signal.throwIfAborted()
    container.append(renderer)
    if (options.initialCfi) {
      try {
        await jump(options.initialCfi)
      } catch (cause) {
        report(cause)
        await renderer.firstSection()
      }
    } else {
      await renderer.firstSection()
    }
    signal.throwIfAborted()
    signal.addEventListener('abort', destroy, { once: true })
    return {
      toc,
      outline,
      get canReturn() {
        return links.canReturn
      },
      returnFromLink: links.back,
      chapterAt: (value) => {
        const { index } = pages.jump(value)
        return chapters[index] ?? ''
      },
      prev: () => turn('prev'),
      next: () => turn('next'),
      scrollStep,
      goTo: (target) => {
        links.clear()
        if (!disposed) void jump(target).catch(report)
      },
      setStyle: (style) => {
        if (!disposed) layout.update(style)
      },
      destroy,
    }
  } catch (error) {
    destroy()
    throw error
  }
}
