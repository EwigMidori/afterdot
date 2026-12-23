// @vitest-environment jsdom
import { afterEach, describe, expect, it } from 'vitest'
import {
  distance,
  doubleTapDistance,
  isDoubleTapPoint,
  isInteractiveTarget,
  sameRange,
  shouldPromoteTouchSelection,
} from './gestureState'

afterEach(() => {
  document.body.replaceChildren()
})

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
})
