import type { Target } from './text'

const active = new WeakMap<Document, Target>()
const current = 'slr-lookup'
export const hintHighlight = 'afterdot-study'

export function addStyles(doc: Document) {
  const tokens = doc.defaultView?.frameElement
  const style = doc.createElementNS('http://www.w3.org/1999/xhtml', 'style')
  const refresh = () => {
    const theme = tokens ? getComputedStyle(tokens) : undefined
    const value = (name: string) => theme?.getPropertyValue(name) || 'transparent'
    style.textContent = [
      'body { touch-action: manipulation; -webkit-user-select: text; user-select: text; }',
      `::highlight(slr-lookup) { background-color: ${value('--target')}; }`,
      `::highlight(${hintHighlight}) {
        text-decoration-line: underline;
        text-decoration-style: dotted;
        text-decoration-thickness: .08em;
        text-decoration-color: color-mix(in srgb, ${value('--foreground')} 40%, transparent);
      }`,
      `a[data-afterdot-note], a[data-afterdot-note] sup, a[data-afterdot-plate] {
        color: ${value('--primary-ink')} !important; font-weight: 600; cursor: pointer;
      }`,
      'a[data-afterdot-plate] { text-decoration: underline; text-underline-offset: .14em; }',
      `a[data-afterdot-link] {
        color: ${value('--primary-ink')} !important; cursor: pointer;
        text-decoration: underline; text-decoration-thickness: .05em; text-underline-offset: .15em;
      }`,
      'a[data-afterdot-note]:not(:has(sup)), a[data-afterdot-note] sup { position: relative; }',
      'a[data-afterdot-note]:not(:has(sup))::after, a[data-afterdot-note] sup::after { content: ""; position: absolute; inset: -.55em -.35em; }',
    ].join('\n')
  }
  refresh()
  doc.head?.append(style)
  const changes = new MutationObserver(refresh)
  if (tokens)
    changes.observe(tokens.ownerDocument.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    })
  return () => {
    changes.disconnect()
    style.remove()
  }
}

function paint(doc: Document, ranges: Range[]) {
  const view = doc.defaultView
  if (!view?.Highlight || !view.CSS?.highlights || !ranges.length) return
  const mark = new view.Highlight()
  for (const range of ranges) mark.add(range)
  view.CSS.highlights.set(current, mark)
}

export function removeHighlight(doc: Document) {
  active.delete(doc)
  doc.defaultView?.CSS?.highlights?.delete(current)
}

export function getTarget(doc: Document) {
  return active.get(doc)
}

export function showTarget(doc: Document, target: Target) {
  removeHighlight(doc)
  // A quiet, single-color anchor preserves the reading position. Paired colors live in the translation.
  active.set(doc, target)
  paint(doc, target.ranges)
}
