import { selectedText } from './content'
import { getTarget } from './highlights'
import { freezeSelection } from './lifecycle'
import { resolveRange, type Target } from './text'

type Direction = 'next' | 'prev'

interface Extension {
  direction: Direction
  pending: boolean
  edge?: Range
  prior: string
  boundary?: string
}

function spanToEdge(doc: Document, dir: Direction, edge?: Range) {
  const range = doc.createRange()
  range.selectNodeContents(doc.body)
  if (edge) {
    if (dir === 'next') range.setStart(edge.startContainer, edge.startOffset)
    else range.setEnd(edge.endContainer, edge.endOffset)
  }
  return range
}

function join(previous: string, current: string, dir: Direction) {
  const parts = dir === 'next' ? [previous, current] : [current, previous]
  return parts.filter(Boolean).join('\n')
}

// Foliate reuses the same iframe for every page of a chapter. The DOM range
// remains authoritative until a new chapter replaces the iframe. Only then
// do we join the outgoing chapter text to the incoming local range.
class SelectionBridge {
  private extension?: Extension

  get direction() {
    return this.extension?.pending ? this.extension.direction : undefined
  }

  canExtend(doc: Document, direction: Direction) {
    const state = this.extension
    if (state && (state.prior || state.pending) && state.direction !== direction) return false
    return Boolean(state?.pending || getTarget(doc)?.lookup.kind === 'selection')
  }

  extend(doc: Document, direction: Direction) {
    if (!this.canExtend(doc, direction)) return false
    const state = this.extension
    const edge = state?.pending ? state.edge : getTarget(doc)?.range
    if (edge && edge.startContainer.ownerDocument !== doc) return false
    // Keep a snapshot before the engine is allowed to destroy the current iframe.
    const boundary =
      state?.pending && state.boundary !== undefined
        ? state.boundary
        : selectedText(spanToEdge(doc, direction, edge), doc).text.trim()
    this.extension = { direction, pending: true, edge, prior: state?.prior ?? '', boundary }
    freezeSelection(doc)
    return true
  }

  detach(doc: Document) {
    const state = this.extension
    if (!state?.pending) {
      this.reset()
      return
    }
    const boundary = state.boundary ?? selectedText(spanToEdge(doc, state.direction), doc).text.trim()
    this.extension = {
      pending: true,
      direction: state.direction,
      prior: join(state.prior, boundary, state.direction),
    }
  }

  // Reuse the fixed endpoint while the reader adjusts the new selection handles.
  resolve(doc: Document, language: string, hit: Target) {
    const state = this.extension
    if (!state) return hit
    const { direction, edge, prior } = state
    const range = spanToEdge(doc, direction, edge)
    if (direction === 'next') range.setEnd(hit.range.endContainer, hit.range.endOffset)
    else range.setStart(hit.range.startContainer, hit.range.startOffset)
    if (range.collapsed) return null
    const result = resolveRange(
      doc,
      language,
      range,
      direction === 'next' ? prior : '',
      direction === 'prev' ? prior : '',
    )
    if (result) this.extension = { ...state, pending: false, boundary: undefined }
    return result
  }

  reset() {
    this.extension = undefined
  }
}

export function createSelectionBridge() {
  return new SelectionBridge()
}
