// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  createSelectionState,
  detectEdgeDirection,
  distance,
  doubleTapDistance,
  edgeDwellMs,
  edgeThreshold,
  isDoubleTapPoint,
  isInteractiveTarget,
  longPressSelectionDelay,
  sameRange,
  shouldPromoteTouchSelection,
} from './gestureState'

afterEach(() => {
  document.body.replaceChildren()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  Reflect.deleteProperty(Range.prototype, 'getBoundingClientRect')
  Reflect.deleteProperty(Range.prototype, 'getClientRects')
})

function stubRangeRects() {
  const rect = function (this: Range) {
    return new DOMRect(this.startOffset * 10, 0, this.toString().length * 10, 20)
  }
  Object.defineProperty(Range.prototype, 'getBoundingClientRect', { configurable: true, value: rect })
  Object.defineProperty(Range.prototype, 'getClientRects', {
    configurable: true,
    value(this: Range) {
      return [rect.call(this)]
    },
  })
}

describe('gestureState helpers', () => {
  it('computes distance and double-tap radius boundary', () => {
    expect(distance({ clientX: 0, clientY: 0 }, { clientX: 3, clientY: 4 })).toBe(5)
    expect(isDoubleTapPoint(undefined, { clientX: 0, clientY: 0 })).toBe(false)
    expect(isDoubleTapPoint({ clientX: 0, clientY: 0 }, { clientX: doubleTapDistance - 1, clientY: 0 })).toBe(
      true,
    )
    expect(isDoubleTapPoint({ clientX: 0, clientY: 0 }, { clientX: doubleTapDistance, clientY: 0 })).toBe(
      false,
    )
  })

  it('compares range endpoints strictly by container and offset', () => {
    const node = document.createTextNode('hello world')
    document.body.append(node)
    const a = document.createRange()
    a.setStart(node, 0)
    a.setEnd(node, 5)
    const b = document.createRange()
    b.setStart(node, 0)
    b.setEnd(node, 5)
    const c = document.createRange()
    c.setStart(node, 0)
    c.setEnd(node, 6)
    expect(sameRange(undefined, a)).toBeFalsy()
    expect(sameRange(a, b)).toBe(true)
    expect(sameRange(a, c)).toBe(false)
  })

  it('promotes touch selections only when moved or newly changed', () => {
    expect(shouldPromoteTouchSelection(false, false, false, 'touch')).toBe(false)
    expect(shouldPromoteTouchSelection(true, false, false, 'mouse')).toBe(true)
    expect(shouldPromoteTouchSelection(false, true, false, 'mouse')).toBe(true)
    expect(shouldPromoteTouchSelection(false, true, true, 'mouse')).toBe(false)
    expect(shouldPromoteTouchSelection(false, true, true, 'touch')).toBe(true)
  })

  it('identifies interactive chapter elements', () => {
    const link = document.createElement('a')
    link.href = '#chapter-2'
    const text = document.createTextNode('next')
    link.append(text)
    const plain = document.createElement('p')
    document.body.append(link, plain)
    expect(isInteractiveTarget(link)).toBeTruthy()
    expect(isInteractiveTarget(plain)).toBeFalsy()
    expect(isInteractiveTarget(null)).toBeFalsy()
  })

  it('detects Kindle-style edge zones for paginated and scrolled flows', () => {
    expect(detectEdgeDirection({ clientX: edgeThreshold, clientY: 100 }, 400, 800, 'paginated')).toBe('prev')
    expect(detectEdgeDirection({ clientX: 400 - edgeThreshold, clientY: 100 }, 400, 800, 'paginated')).toBe(
      'next',
    )
    expect(detectEdgeDirection({ clientX: 200, clientY: 100 }, 400, 800, 'paginated')).toBeUndefined()
    expect(detectEdgeDirection({ clientX: 200, clientY: edgeThreshold }, 400, 800, 'scrolled')).toBe('prev')
    expect(detectEdgeDirection({ clientX: 200, clientY: 800 - edgeThreshold }, 400, 800, 'scrolled')).toBe(
      'next',
    )
  })

  it('emits selection lookup even when iOS swallows pointerup/pointercancel and ignores secondary touch', () => {
    vi.useFakeTimers()
    stubRangeRects()
    const p = document.createElement('p')
    const node = document.createTextNode('Quiet morning rain.')
    p.append(node)
    document.body.append(p)
    const onLookup = vi.fn()
    const controller = createSelectionState(document, { language: 'en', onLookup })

    controller.start(
      new PointerEvent('pointerdown', { button: 0, isPrimary: true, pointerType: 'touch', clientX: 20 }),
    )
    document.getSelection()?.setBaseAndExtent(node, 0, node, 13)
    controller.selectionChanged()
    // Secondary touch must not cancel the active selection lookup timer.
    controller.start(
      new PointerEvent('pointerdown', { button: 0, isPrimary: false, pointerType: 'touch', clientX: 30 }),
    )
    vi.advanceTimersByTime(longPressSelectionDelay - 1)
    expect(onLookup).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(onLookup).toHaveBeenCalledExactlyOnceWith({
      kind: 'selection',
      text: 'Quiet morning',
      sentence: 'Quiet morning rain.',
    })
  })

  it('triggers onEdgeExtend after dwelling at the page edge with an active selection and suppresses contextmenu', () => {
    vi.useFakeTimers()
    vi.stubGlobal('matchMedia', () => ({ matches: true }))
    const p = document.createElement('p')
    const node = document.createTextNode('Quiet morning rain.')
    p.append(node)
    document.body.append(p)
    const onEdgeExtend = vi.fn()
    const controller = createSelectionState(document, {
      language: 'en',
      getFlow: () => 'paginated',
      onEdgeExtend,
      onLookup: vi.fn(),
    })

    const width = window.innerWidth
    controller.start(
      new PointerEvent('pointerdown', { button: 0, isPrimary: true, pointerType: 'touch', clientX: 120 }),
    )
    document.getSelection()?.setBaseAndExtent(node, 0, node, 5)
    controller.move(
      new PointerEvent('pointermove', {
        button: 0,
        isPrimary: true,
        pointerType: 'touch',
        clientX: width - 8,
      }),
    )
    vi.advanceTimersByTime(edgeDwellMs)
    expect(onEdgeExtend).toHaveBeenCalledExactlyOnceWith('next')

    const menu = new MouseEvent('contextmenu', { cancelable: true })
    Object.defineProperty(menu, 'target', { value: p })
    controller.contextMenu(menu)
    expect(menu.defaultPrevented).toBe(true)
  })
})
