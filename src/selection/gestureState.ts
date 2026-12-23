import { isChapterElement } from '../engine/chapterTarget'
import type { LevelIndex } from '../language/lib/resources'
import type { createSelectionBridge } from './bridge'
import { removeHighlight, showTarget } from './highlights'
import { freezeSelection } from './lifecycle'
import { type Lookup, resolveDrag, resolveTap } from './text'

export interface Point {
  clientX: number
  clientY: number
}

export const doubleTapMs = 260
export const dragDistance = 9
export const doubleTapDistance = 20
export const selectionDelay = 220
export const longPressSelectionDelay = 420
export const edgeThreshold = 36
export const edgeDwellMs = 450

export function distance(a: Point, b: Point) {
  return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY)
}

export function isInteractiveTarget(target: EventTarget | null) {
  return (
    isChapterElement(target) &&
    target.closest('a[href],a[data-afterdot-note],a[data-afterdot-plate],a[data-afterdot-link],button,input')
  )
}

export function sameRange(a: Range | undefined, b: Range) {
  return (
    a &&
    a.startContainer === b.startContainer &&
    a.endContainer === b.endContainer &&
    a.startOffset === b.startOffset &&
    a.endOffset === b.endOffset
  )
}

export function shouldPromoteTouchSelection(
  moved: boolean,
  changed: boolean,
  hasLast: boolean,
  type: string,
) {
  return moved || (changed && (!hasLast || type === 'touch'))
}

export function isDoubleTapPoint(last: Point | undefined, current: Point) {
  return Boolean(last && distance(last, current) < doubleTapDistance)
}

export function detectEdgeDirection(
  point: Point,
  width: number,
  height: number,
  flow: 'paginated' | 'scrolled' = 'paginated',
): 'prev' | 'next' | undefined {
  if (flow === 'scrolled') {
    if (height <= 0) return undefined
    if (point.clientY <= edgeThreshold) return 'prev'
    if (point.clientY >= height - edgeThreshold) return 'next'
    return undefined
  }
  if (width <= 0) return undefined
  if (point.clientX <= edgeThreshold) return 'prev'
  if (point.clientX >= width - edgeThreshold) return 'next'
  return undefined
}

export interface SelectionStateOptions {
  language: string
  getLevels?: () => LevelIndex | undefined
  getFlow?: () => 'paginated' | 'scrolled'
  bridge?: ReturnType<typeof createSelectionBridge>
  onSelecting?: () => void
  onEdgeExtend?: (direction: 'prev' | 'next') => void
  onLookup: (item: Lookup | null) => void
}

export function createSelectionState(
  doc: Document,
  { language, onLookup, onSelecting, onEdgeExtend, bridge, getLevels, getFlow }: SelectionStateOptions,
) {
  let down: PointerEvent | undefined
  let last: Point | undefined
  let pendingTouch: PointerEvent | undefined
  let dispatched: Range | undefined
  let original: Range | undefined
  let moved = false
  let ignoreClick = false
  let edgeDirection: 'prev' | 'next' | undefined
  let tapTimer: ReturnType<typeof setTimeout> | undefined
  let selectTimer: ReturnType<typeof setTimeout> | undefined
  let edgeTimer: ReturnType<typeof setTimeout> | undefined

  function clearEdge() {
    clearTimeout(edgeTimer)
    edgeTimer = undefined
    edgeDirection = undefined
  }

  function cancel() {
    clearTimeout(tapTimer)
    clearTimeout(selectTimer)
    clearEdge()
    last = undefined
    pendingTouch = undefined
    dispatched = undefined
  }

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

  function scheduleEdgeExtend(point: Point) {
    if (!onEdgeExtend || !currentRange()) {
      clearEdge()
      return
    }
    const view = doc.defaultView
    const width = view?.innerWidth ?? 0
    const height = view?.innerHeight ?? 0
    const direction = detectEdgeDirection(point, width, height, getFlow?.() ?? 'paginated')
    if (!direction) {
      clearEdge()
      return
    }
    if (edgeDirection === direction && edgeTimer !== undefined) return
    clearEdge()
    edgeDirection = direction
    edgeTimer = setTimeout(() => {
      edgeTimer = undefined
      const dir = edgeDirection
      edgeDirection = undefined
      if (dir && currentRange()) onEdgeExtend(dir)
    }, edgeDwellMs)
  }

  function selectionChanged() {
    clearTimeout(selectTimer)
    const selected = currentRange()
    if (!selected || sameRange(dispatched, selected)) {
      if (!selected) clearEdge()
      return
    }
    dispatched = undefined
    removeHighlight(doc)
    onSelecting?.()
    // On iOS WKWebView, UIKit can claim long-press selection handles without sending
    // a matching pointerup/pointercancel. Fall back after a longer delay when down stays set.
    const delay = down ? longPressSelectionDelay : selectionDelay
    selectTimer = setTimeout(lookupSelection, delay)
  }

  function click(e: MouseEvent) {
    if (ignoreClick || down || e.button !== 0 || e.defaultPrevented || isInteractiveTarget(e.target)) return
    const double = isDoubleTapPoint(last, e)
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
    bridge?.reset()
    cancel()
    freezeSelection(doc)
    removeHighlight(doc)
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

  function start(e: PointerEvent) {
    if (e.isPrimary === false) {
      // Secondary/palm touches during handle drags must not cancel an active selection lookup.
      if (!currentRange()) {
        ignoreClick = true
        clearTimeout(tapTimer)
      }
      return
    }
    ignoreClick = e.button !== 0
    if (ignoreClick) {
      down = undefined
      clearTimeout(tapTimer)
      if (!currentRange()) cancel()
      return
    }
    clearTimeout(selectTimer)
    clearTimeout(tapTimer)
    clearEdge()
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
    if (!down) return
    if (distance(e, down) > dragDistance) {
      moved = true
      clearTimeout(tapTimer)
      last = undefined
      pendingTouch = undefined
    }
    if (moved) scheduleEdgeExtend(e)
  }

  function finish(e: PointerEvent) {
    if (!down) return
    move(e)
    clearEdge()
    const quickTouch = e.pointerType === 'touch' && e.timeStamp - down.timeStamp < doubleTapMs
    down = undefined
    // Android collapses an existing selection on synthetic mousedown, *after*
    // touch pointerup. Only a newly created selection should consume that tap.
    const selected = currentRange()
    const changed = Boolean(selected && !sameRange(original, selected))
    original = undefined
    if (shouldPromoteTouchSelection(moved, changed, Boolean(last), e.pointerType)) {
      ignoreClick = true
      selectionChanged()
    } else if (
      quickTouch &&
      !selected &&
      !bridge?.direction &&
      !isInteractiveTarget(e.target) &&
      !e.defaultPrevented
    ) {
      // Keep single taps on the normal click path. Consume a second tap once
      // even if delayed synthetic clicks arrive after the sentence opens.
      if (isDoubleTapPoint(last, e)) {
        click(e)
        ignoreClick = true
      } else pendingTouch = e
    }
  }

  function abort() {
    clearTimeout(tapTimer)
    clearEdge()
    last = undefined
    pendingTouch = undefined
    dispatched = undefined
    down = undefined
    ignoreClick = true
    selectionChanged()
  }

  function contextMenu(e: MouseEvent) {
    if (isInteractiveTarget(e.target)) return
    const coarse = doc.defaultView?.matchMedia?.('(pointer:coarse)').matches
    if (coarse || currentRange()) e.preventDefault()
  }

  return { cancel, start, move, finish, abort, selectionChanged, click, contextMenu }
}
