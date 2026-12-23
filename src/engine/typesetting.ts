import type { Paginator } from 'foliate-js/paginator.js'
import type { ReaderStyle } from './reader'

export type NightImagesMode = 'original' | 'dim' | 'invert'
export type ChapterStyle = ReaderStyle & { nightImages?: NightImagesMode }

// Keep the book's own display typography and alignment for captions, verse,
// illustration pages, title blocks, lists and tables.
const paragraph = `p:not(
  [align="center" i], [align="right" i], [role="heading"], [class*="center" i],
  [class*="caption" i], [class*="title" i], [class*="poem" i], [class*="verse" i],
  [style*="center" i], [style*="right" i], :has(img,svg), :is(figure,table,li,pre,aside,blockquote) p
)`

export function chapterCss(style: ChapterStyle) {
  const { foreground, background, fontFamily, fontSize, lineHeight, indent, align, nightImages } = style
  const family = fontFamily ? `font-family: ${fontFamily} !important;` : ''
  const nightImageRule =
    nightImages === 'dim'
      ? 'img,svg { filter: brightness(0.84) contrast(0.96); }'
      : nightImages === 'invert'
        ? 'img,svg { filter: invert(1) hue-rotate(180deg); }'
        : ''
  return `
    ${style.fontCss ?? ''}
    html, body {
      font-size: ${fontSize}px !important;
      ${family}
      color: ${foreground} !important;
      line-height: ${lineHeight} !important;
      background: ${background} !important;
      -webkit-text-size-adjust: 100%;
      text-rendering: optimizeLegibility;
    }
    body { padding: 0 !important; overflow-wrap: anywhere; }
    ${style.rubyInset ? `body { padding-top: ${style.rubyInset}px !important; -webkit-box-decoration-break: clone; box-decoration-break: clone; }` : ''}
    ${paragraph} {
      ${family}
      line-height: ${lineHeight} !important;
      margin-block: 0 ${style.paragraphGap ?? 0.6}em !important;
      ${typeof indent === 'number' ? `text-indent: ${indent}em !important;` : ''}
      ${align && align !== 'original' ? `text-align: ${align} !important;` : ''}
    }
    h1,h2,h3 { line-height: 1.28; font-weight: 600; margin-block: 0.7em 1.15em; break-after: avoid; text-wrap: balance; }
    h1 { font-size: 1.8em; }
    h2 { font-size: 1.55em; }
    img,svg { max-inline-size: 100%; }
    ${nightImageRule}
    img[width][height], img[style*="width" i][style*="height" i] { height:auto !important; }
    img.firstletter { max-inline-size: min(30%, 5em) !important; height:auto !important; }
    rt { font-size: 0.55em; }
    :where(body, p, span) { -webkit-tap-highlight-color: transparent; }
  `
}

// A zero gap lets foliate's visible-range search include the previous column.
// Reserve 1% on either edge inside the renderer and compensate in its width.
const gutter = 0.01
function measure(style: ReaderStyle) {
  const text = 1 - 2 * gutter
  const inset = (style.side ?? 20) * 2
  return `min(calc((100% - ${inset}px) / ${text}), ${(style.width ?? 680) / text}px)`
}

export function bindTypesetting(renderer: Paginator, initial: ReaderStyle, report: (cause: unknown) => void) {
  const view = renderer.ownerDocument.defaultView
  let frame: number | undefined
  let queued = initial
  let currentCss = ''
  let currentWidth = ''
  let pendingAnchor: Range | undefined
  let sheet: HTMLStyleElement | undefined
  let closed = false
  renderer.setAttribute('margin', '0px')
  renderer.setAttribute('max-inline-size', '1024px')
  renderer.setAttribute('max-column-count', '1')

  const apply = () => {
    frame = undefined
    const css = chapterCss(queued)
    const width = measure(queued)
    const restyle = css !== currentCss
    const changeFlow = renderer.getAttribute('flow') !== queued.flow
    if (!restyle && width === currentWidth && !changeFlow) return

    // After percentage jumps foliate keeps a fraction as its internal anchor.
    // Pin it to a DOM position before the first reflow, then let foliate keep
    // that same anchor across all intermediate slider positions.
    if (pendingAnchor && pendingAnchor.startContainer.ownerDocument === renderer.getContents()[0]?.doc) {
      void renderer.scrollToAnchor(pendingAnchor).catch(report)
    }
    pendingAnchor = undefined
    if (restyle) {
      currentCss = css
      if (sheet) sheet.textContent = css
    }
    if (width !== currentWidth) {
      // Foliate observes its own viewport and reflows after the width changes.
      renderer.style.width = width
      currentWidth = width
    }
    if (changeFlow) {
      const gap = queued.flow === 'scrolled' ? gutter / (1 + gutter) : gutter
      renderer.setAttribute('gap', `${gap * 100}%`)
      renderer.setAttribute('flow', queued.flow)
    } else if (restyle) renderer.render()
    if (restyle && sheet?.ownerDocument.fonts?.status === 'loading') {
      const doc = sheet.ownerDocument
      void doc.fonts.ready
        .then(() => {
          if (!closed && currentCss === css && renderer.getContents()[0]?.doc === doc) renderer.render()
        })
        .catch(report)
    }
  }
  apply()
  const cancel = () => {
    if (frame !== undefined) view?.cancelAnimationFrame(frame)
    frame = undefined
  }
  return {
    // Foliate's setStyles schedules an unguarded callback against its current
    // iframe. Keep our own sheet so closing during a font swap is safe.
    attach(doc: Document) {
      sheet = doc.createElement('style')
      sheet.textContent = currentCss
      doc.head.append(sheet)
    },
    relocate(reason: string, range: Range, fraction: number) {
      if (reason === 'anchor') {
        // Images and fonts can finish loading after the navigation event.
        if (pendingAnchor) pendingAnchor = range
        return
      }
      pendingAnchor = reason === 'navigation' && fraction > 0 ? range : undefined
    },
    update(style: ReaderStyle) {
      queued = style
      if (renderer.getAttribute('flow') !== style.flow || !view?.requestAnimationFrame) {
        cancel()
        apply()
      } else if (frame === undefined) frame = view.requestAnimationFrame(apply)
    },
    destroy() {
      closed = true
      cancel()
      sheet = undefined
      pendingAnchor = undefined
    },
  }
}
