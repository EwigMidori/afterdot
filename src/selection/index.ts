import { isChapterElement } from '../engine/chapterTarget'
import type { LevelIndex } from '../language/lib/resources'
import type { createSelectionBridge } from './bridge'
import { addStyles, removeHighlight, showTarget } from './highlights'
import { freezeSelection, registerSelection, stopExtension } from './lifecycle'
import { type Lookup, resolveDrag, resolveTap } from './text'

export { createSelectionBridge } from './bridge'
export { freezeSelection } from './lifecycle'
export type { Lookup } from './text'

interface Options {
  language: string
  getLevels?: () => LevelIndex | undefined
  bridge?: ReturnType<typeof createSelectionBridge>
  onSelecting?: () => void
  onLookup: (item: Lookup | null) => void
}

interface Point {
  clientX: number
  clientY: number
}

const doubleTapMs = 260
const dragDistance = 9
const doubleTapDistance = 20
const selectionDelay = 220

function distance(a: Point, b: Point) {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}

function interactive(target: EventTarget | null) {
  return (
    isChapterElement(target) &&
    target.closest('a[href],a[data-afterdot-note],a[data-afterdot-plate],a[data-afterdot-link],button,input')
  )
}

function sameRange(a: Range | undefined, b: Range) {
  return (
    a &&
    a.startContainer === b.startContainer &&
    a.endContainer === b.endContainer &&
    a.startOffset === b.startOffset &&
    a.endOffset === b.endOffset
  )
}

export function clearSelection(doc: Document) {
  stopExtension(doc)
  freezeSelection(doc)
  removeHighlight(doc)
}

export function bindSelection(
  doc: Document,
  { language, onLookup, onSelecting, bridge, getLevels }: Options,
): () => void {
  const removeStyles = addStyles(doc)
  let down: PointerEvent | undefined
  let last: Point | undefined
  let pendingTouch: PointerEvent | undefined
  let dispatched: Range | undefined
  let original: Range | undefined
  let moved = false
  let ignoreClick = false
  let tapTimer: ReturnType<typeof setTimeout> | undefined
  let selectTimer: ReturnType<typeof setTimeout> | undefined

  function cancel() {
    clearTimeout(tapTimer)
    clearTimeout(selectTimer)
    last = undefined
    pendingTouch = undefined
    dispatched = undefined
  }
  const unregister = registerSelection(doc, { cancelPending: cancel, stopExtension: () => bridge?.reset() })

  function currentRange() {
    const native = doc.getSelection()
    if (native && !native.isCollapsed && native.rangeCount) return native.getRangeAt(0)
  }

  function lookupSelection() {
    const hit = resolveDrag(doc, language)
    if (!hit) return
    const { range } = hit
    if (sameRange(dispatched, range)) return
    const target = bridge ? bridge.resolve(doc, language, hit) : hit
    if (!target) return
    cancel()
    dispatched = range
    showTarget(doc, target)
    onLookup(target.lookup)
  }

  function start(e: PointerEvent) {
    ignoreClick = e.button !== 0 || e.isPrimary === false
    if (ignoreClick) {
      down = undefined
      cancel()
      return
    }
    clearTimeout(selectTimer)
    clearTimeout(tapTimer)
    // WKWebView can deliver both pointerups before the first compatibility click.
    if (pendingTouch && e.pointerType === 'touch' && e.timeStamp - pendingTouch.timeStamp < doubleTapMs)
      last = pendingTouch
    pendingTouch = undefined
    if (last && distance(last, e) >= doubleTapDistance) last = undefined
    original = currentRange()?.cloneRange()
    if (!bridge?.direction && !e.shiftKey) bridge?.reset()
    down = e
    moved = false
  }

  function move(e: PointerEvent) {
    if (down && distance(e, down) > dragDistance) {
      moved = true
      cancel()
    }
  }

  function finish(e: PointerEvent) {
    if (!down) return
    move(e)
    const quickTouch = e.pointerType === 'touch' && e.timeStamp - down.timeStamp < doubleTapMs
    down = undefined
    // Android collapses an existing selection on synthetic mousedown, *after*
    // touch pointerup. Only a newly created selection should consume that tap.
    const selected = currentRange()
    const changed = selected && !sameRange(original, selected)
    original = undefined
    if (moved || (changed && (!last || e.pointerType === 'touch'))) {
      ignoreClick = true
      selectionChanged()
    } else if (
      quickTouch &&
      !selected &&
      !bridge?.direction &&
      !interactive(e.target) &&
      !e.defaultPrevented
    ) {
      // Keep single taps on the normal click path. Consume a second tap once
      // even if delayed synthetic clicks arrive after the sentence opens.
      if (last && distance(last, e) < doubleTapDistance) {
        click(e)
        ignoreClick = true
      } else pendingTouch = e
    }
  }

  function abort() {
    cancel()
    down = undefined
    ignoreClick = true
    selectionChanged()
  }

  function selectionChanged() {
    clearTimeout(selectTimer)
    const selected = currentRange()
    if (!selected || sameRange(dispatched, selected)) return
    dispatched = undefined
    removeHighlight(doc)
    onSelecting?.()
    if (down) return
    // Android can issue pointercancel before a native long-press selection.
    selectTimer = setTimeout(lookupSelection, selectionDelay)
  }

  function click(e: MouseEvent) {
    if (ignoreClick || down || e.button !== 0 || e.defaultPrevented || interactive(e.target)) return
    const double = Boolean(last && distance(last, e) < doubleTapDistance)
    const hit = resolveTap(doc, language, e.clientX, e.clientY, double, getLevels?.())
    if (hit && bridge?.direction) {
      freezeSelection(doc)
      const extended = bridge.resolve(doc, language, hit)
      if (extended) {
        showTarget(doc, extended)
        onLookup(extended.lookup)
      }
      return
    }
    clearSelection(doc)
    if (!hit) {
      onLookup(null)
      return
    }
    showTarget(doc, hit)
    if (hit.lookup.kind === 'sentence') {
      onLookup(hit.lookup)
      return
    }
    last = e
    tapTimer = setTimeout(() => {
      last = undefined
      onLookup(hit.lookup)
    }, doubleTapMs)
  }

  doc.addEventListener('pointerdown', start)
  doc.addEventListener('pointermove', move)
  doc.addEventListener('pointerup', finish)
  doc.addEventListener('pointercancel', abort)
  doc.addEventListener('selectionchange', selectionChanged)
  doc.addEventListener('click', click)
  return () => {
    doc.removeEventListener('pointerdown', start)
    doc.removeEventListener('pointermove', move)
    doc.removeEventListener('pointerup', finish)
    doc.removeEventListener('pointercancel', abort)
    doc.removeEventListener('selectionchange', selectionChanged)
    doc.removeEventListener('click', click)
    bridge?.detach(doc)
    freezeSelection(doc)
    removeHighlight(doc)
    unregister()
    removeStyles()
  }
}
