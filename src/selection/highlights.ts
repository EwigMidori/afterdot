import type { Target } from './text'

const active = new WeakMap<Document, Target>()

export const highlightLayers = {
  lookup: { name: 'slr-lookup', priority: 2 },
  skeletonTrunk: { name: 'afterdot-skeleton-trunk', priority: 1 },
  skeletonClause: { name: 'afterdot-skeleton-clause', priority: 1 },
  skeletonMod: { name: 'afterdot-skeleton-mod', priority: 1 },
  study: { name: 'afterdot-study', priority: -1 },
  posCalm: { name: 'afterdot-pos-calm', priority: -2 },
  beeline0: { name: 'afterdot-beeline-0', priority: -2 },
  beeline1: { name: 'afterdot-beeline-1', priority: -2 },
  beeline2: { name: 'afterdot-beeline-2', priority: -2 },
  beeline3: { name: 'afterdot-beeline-3', priority: -2 },
} as const

export const beelineLayers = [
  highlightLayers.beeline0,
  highlightLayers.beeline1,
  highlightLayers.beeline2,
  highlightLayers.beeline3,
] as const

export type HighlightLayer = (typeof highlightLayers)[keyof typeof highlightLayers]
export type HighlightLayerName = HighlightLayer['name']

const current = highlightLayers.lookup.name
export const hintHighlight = highlightLayers.study.name
export const posCalmHighlight = highlightLayers.posCalm.name

export function addStyles(doc: Document) {
  const tokens = doc.defaultView?.frameElement
  const style = doc.createElementNS('http://www.w3.org/1999/xhtml', 'style')
  const refresh = () => {
    const theme = tokens ? getComputedStyle(tokens) : undefined
    const value = (name: string, fallback = 'transparent') => theme?.getPropertyValue(name).trim() || fallback
    const fg = value('--foreground')
    const dim = value('--tint-dim-ink', fg)
    style.textContent = [
      'body { touch-action: manipulation; -webkit-user-select: text; user-select: text; -webkit-touch-callout: none; }',
      // Orthogonal CSS properties prevent passive tint, study hints, projections and focus from clobbering each other.
      `::highlight(${highlightLayers.posCalm.name}) { color: ${dim}; }`,
      ...beelineLayers.map(
        (layer, index) => `::highlight(${layer.name}) { color: ${value(`--beeline-${index}`, fg)}; }`,
      ),
      `::highlight(${highlightLayers.study.name}) {
        text-decoration-line: underline;
        text-decoration-style: dotted;
        text-decoration-thickness: .08em;
        text-decoration-color: color-mix(in srgb, ${fg} 40%, transparent);
      }`,
      `::highlight(${highlightLayers.skeletonTrunk.name}) {
        background-color: ${value('--proj-trunk')};
        text-decoration-line: underline;
        text-decoration-thickness: .09em;
        text-decoration-color: color-mix(in srgb, ${fg} 55%, transparent);
      }`,
      `::highlight(${highlightLayers.skeletonClause.name}) {
        background-color: ${value('--proj-clause')};
      }`,
      `::highlight(${highlightLayers.skeletonMod.name}) {
        background-color: ${value('--proj-mod')};
      }`,
      `::highlight(${highlightLayers.lookup.name}) { background-color: ${value('--target')}; }`,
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

export function highlightRegistry(doc: Document) {
  const view = doc.defaultView
  if (!view?.Highlight || !view.CSS?.highlights) return undefined
  return { view, highlights: view.CSS.highlights }
}

export function publishHighlight(doc: Document, layer: HighlightLayer, mark: Highlight) {
  const registry = highlightRegistry(doc)
  if (!registry) return () => {}
  mark.priority = layer.priority
  registry.highlights.set(layer.name, mark)
  return () => {
    if (registry.highlights.get(layer.name) === mark) registry.highlights.delete(layer.name)
  }
}

export function setHighlightLayer(doc: Document, layer: HighlightLayer, ranges: Iterable<AbstractRange>) {
  const registry = highlightRegistry(doc)
  if (!registry) return () => {}
  const mark = new registry.view.Highlight()
  let count = 0
  for (const range of ranges) {
    mark.add(range)
    count++
  }
  if (!count) {
    registry.highlights.delete(layer.name)
    return () => {}
  }
  return publishHighlight(doc, layer, mark)
}

export function clearHighlightLayer(doc: Document, name: HighlightLayerName) {
  doc.defaultView?.CSS?.highlights?.delete(name)
}

export function removeHighlight(doc: Document) {
  active.delete(doc)
  clearHighlightLayer(doc, current)
}

export function getTarget(doc: Document) {
  return active.get(doc)
}

export function showTarget(doc: Document, target: Target) {
  removeHighlight(doc)
  // A quiet, single-color anchor preserves the reading position. Paired colors live in the translation.
  active.set(doc, target)
  setHighlightLayer(doc, highlightLayers.lookup, target.ranges)
}
