// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react'
import { useRef } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type SheetDragOptions, useSheetDrag } from './useSheetDrag'

let matchesQuery = true
let rafQueue: FrameRequestCallback[] = []

function mockMatchMedia(matching: (query: string) => boolean) {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: matching(query),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  })
}

function pointerEvent(type: string, init: { clientX?: number; clientY?: number; timeStamp?: number } = {}) {
  const event = new Event(type, { bubbles: true, cancelable: true }) as PointerEvent
  Object.defineProperties(event, {
    button: { value: 0 },
    isPrimary: { value: true },
    pointerId: { value: 1 },
    clientX: { value: init.clientX ?? 100 },
    clientY: { value: init.clientY ?? 100 },
  })
  return event
}

function TestSheet({ close, options }: { close: () => void; options?: SheetDragOptions }) {
  const sheetRef = useRef<HTMLElement>(null)
  const headerRef = useSheetDrag(sheetRef, close, options)
  return (
    <aside ref={sheetRef} data-testid="sheet">
      <header ref={headerRef} data-testid="header">
        <span>Title</span>
        <button type="button" data-testid="close-btn">
          X
        </button>
      </header>
      <div data-testid="content">Body</div>
    </aside>
  )
}

beforeEach(() => {
  matchesQuery = true
  rafQueue = []
  mockMatchMedia((query) => (query.includes('prefers-reduced-motion') ? false : matchesQuery))
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafQueue.push(cb)
    return rafQueue.length
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('useSheetDrag bidirectional support', () => {
  it('dismisses bottom sheet on downward drag from header or top edge, ignores when scrolled down', () => {
    const close = vi.fn()
    const { getByTestId } = render(
      <TestSheet
        close={close}
        options={{ direction: 'down', mediaQuery: '(max-width: 999px)', allowContentEdge: true }}
      />,
    )
    const sheet = getByTestId('sheet')
    const header = getByTestId('header')
    const content = getByTestId('content')
    Object.defineProperty(sheet, 'getBoundingClientRect', { value: () => ({ height: 300 }) })
    Object.defineProperty(sheet, 'clientHeight', { value: 300 })
    Object.defineProperty(sheet, 'scrollHeight', { value: 600 })

    // Button click inside header does not start drag.
    getByTestId('close-btn').dispatchEvent(pointerEvent('pointerdown', { clientY: 10 }))
    getByTestId('close-btn').dispatchEvent(pointerEvent('pointermove', { clientY: 160 }))
    getByTestId('close-btn').dispatchEvent(pointerEvent('pointerup', { clientY: 160 }))
    expect(close).not.toHaveBeenCalled()

    // Dragging down when content is scrolled away from top does not dismiss.
    sheet.scrollTop = 50
    content.dispatchEvent(pointerEvent('pointerdown', { clientY: 50 }))
    content.dispatchEvent(pointerEvent('pointermove', { clientY: 200 }))
    content.dispatchEvent(pointerEvent('pointerup', { clientY: 200 }))
    for (const cb of rafQueue.splice(0)) cb(16)
    expect(close).not.toHaveBeenCalled()

    // Dragging down from header dismisses.
    header.dispatchEvent(pointerEvent('pointerdown', { clientY: 20 }))
    header.dispatchEvent(pointerEvent('pointermove', { clientY: 160 }))
    expect(sheet.style.translate).not.toBe('')
    header.dispatchEvent(pointerEvent('pointerup', { clientY: 160 }))
    for (const cb of rafQueue.splice(0)) cb(32)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('dismisses top sheet on upward drag only when scrolled to bottom or from header', () => {
    const close = vi.fn()
    const { getByTestId } = render(
      <TestSheet
        close={close}
        options={{ direction: 'up', mediaQuery: '(max-width: 999px)', allowContentEdge: true }}
      />,
    )
    const sheet = getByTestId('sheet')
    const content = getByTestId('content')
    Object.defineProperty(sheet, 'getBoundingClientRect', { value: () => ({ height: 300 }) })
    Object.defineProperty(sheet, 'clientHeight', { value: 300 })
    Object.defineProperty(sheet, 'scrollHeight', { value: 600 })

    // Not at bottom edge -> no dismiss.
    sheet.scrollTop = 100
    content.dispatchEvent(pointerEvent('pointerdown', { clientY: 200 }))
    content.dispatchEvent(pointerEvent('pointermove', { clientY: 40 }))
    content.dispatchEvent(pointerEvent('pointerup', { clientY: 40 }))
    for (const cb of rafQueue.splice(0)) cb(16)
    expect(close).not.toHaveBeenCalled()

    // At bottom edge -> upward swipe dismisses.
    sheet.scrollTop = 300
    content.dispatchEvent(pointerEvent('pointerdown', { clientY: 220 }))
    content.dispatchEvent(pointerEvent('pointermove', { clientY: 60 }))
    content.dispatchEvent(pointerEvent('pointerup', { clientY: 60 }))
    for (const cb of rafQueue.splice(0)) cb(32)
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('stays inactive on wide viewports when mediaQuery does not match', () => {
    matchesQuery = false
    const close = vi.fn()
    const { getByTestId } = render(
      <TestSheet
        close={close}
        options={{ direction: 'down', mediaQuery: '(max-width: 999px)', allowContentEdge: true }}
      />,
    )
    const header = getByTestId('header')
    header.dispatchEvent(pointerEvent('pointerdown', { clientY: 20 }))
    header.dispatchEvent(pointerEvent('pointermove', { clientY: 200 }))
    header.dispatchEvent(pointerEvent('pointerup', { clientY: 200 }))
    for (const cb of rafQueue.splice(0)) cb(16)
    expect(close).not.toHaveBeenCalled()
  })
})
