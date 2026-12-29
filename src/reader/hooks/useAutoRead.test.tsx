// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type ScrollStepResult, useAutoRead } from './useAutoRead'

let rafQueue: FrameRequestCallback[] = []
let rafId = 0

function flushRaf(timestamp: number) {
  const callbacks = [...rafQueue]
  rafQueue = []
  for (const cb of callbacks) cb(timestamp)
}

function makeTouchEvent(type: string, x: number, y: number) {
  const event = new Event(type, { bubbles: true, cancelable: true }) as TouchEvent
  Object.defineProperty(event, 'touches', {
    value: type === 'touchend' || type === 'touchcancel' ? [] : [{ clientX: x, clientY: y }],
  })
  return event
}

beforeEach(() => {
  rafQueue = []
  rafId = 0
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => {
    rafQueue.push(cb)
    return ++rafId
  })
  vi.stubGlobal('cancelAnimationFrame', () => {})
})

afterEach(() => {
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
  Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
})

describe('useAutoRead', () => {
  it('uses onScrollStep, applies next-section cooldown, pauses on at-end, and manages WakeLock', async () => {
    const release = vi.fn(async () => {})
    const request = vi.fn(async () => ({ release }))
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })

    let stepOutcome: ScrollStepResult = 'scrolled'
    const onScrollStep = vi.fn((_px: number) => stepOutcome)
    const container = document.createElement('div')

    const { result, unmount } = renderHook(() =>
      useAutoRead({
        flow: 'scrolled',
        blocked: false,
        containerRef: { current: container },
        onScrollStep,
        onNextPage: vi.fn(),
        onChangeFlow: vi.fn(),
      }),
    )

    expect(result.current.active).toBe(false)
    expect(result.current.mode).toBe('scroll')

    act(() => result.current.start())
    expect(result.current.active).toBe(true)
    expect(request).toHaveBeenCalledWith('screen')

    // 500ms at 40 px/s -> accumulates 20px via onScrollStep.
    act(() => {
      flushRaf(100)
      flushRaf(250)
      flushRaf(400)
      flushRaf(600)
    })
    const totalPx = onScrollStep.mock.calls.reduce((sum, call) => sum + Number(call[0]), 0)
    expect(totalPx).toBe(20)

    // Returning next-section triggers 450ms cooldown so subsequent frames do not spam section jumps.
    stepOutcome = 'next-section'
    const callsBeforeNext = onScrollStep.mock.calls.length
    act(() => {
      flushRaf(700)
      flushRaf(800)
      flushRaf(900)
    })
    expect(onScrollStep.mock.calls.length).toBe(callsBeforeNext + 1)

    // After cooldown expires, at-end pauses cleanly and releases WakeLock.
    stepOutcome = 'at-end'
    act(() => {
      flushRaf(1100)
      flushRaf(1250)
      flushRaf(1400)
    })
    expect(result.current.paused).toBe(true)
    await Promise.resolve()
    expect(release).toHaveBeenCalledTimes(1)

    unmount()
  })

  it('updates progressBarRef directly without React re-renders and turns pages on interval', () => {
    const onNextPage = vi.fn()
    const onChangeFlow = vi.fn()
    const container = document.createElement('div')
    const bar = document.createElement('div')
    let renders = 0

    const { result } = renderHook(() => {
      renders += 1
      return useAutoRead({
        flow: 'paginated',
        blocked: false,
        containerRef: { current: container },
        onNextPage,
        onChangeFlow,
      })
    })
    result.current.progressBarRef.current = bar

    act(() => result.current.start())
    act(() => {
      result.current.adjustSpeed(1)
      result.current.adjustSpeed(1)
      result.current.adjustSpeed(1)
    })
    expect(result.current.pageSeconds).toBe(5)

    const rendersBeforeLoop = renders
    act(() => {
      flushRaf(100)
      for (let t = 300; t <= 2700; t += 200) flushRaf(t)
    })
    expect(renders).toBe(rendersBeforeLoop)
    expect(bar.style.transform).toBe('scaleX(0.52)')
    expect(onNextPage).not.toHaveBeenCalled()

    act(() => {
      for (let t = 2900; t <= 5100; t += 200) flushRaf(t)
    })
    expect(onNextPage).toHaveBeenCalledTimes(1)
    expect(bar.style.transform).toBe('scaleX(0)')

    act(() => result.current.switchMode('scroll'))
    expect(onChangeFlow).toHaveBeenCalledWith('scrolled')
  })

  it('ignores tiny touch jitter (< 10px) and pauses on >= 10px drag, wheel, blocked, hidden, or atEnd', () => {
    const container = document.createElement('div')
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: undefined })

    const { result, rerender } = renderHook(
      ({ blocked, atEnd }) =>
        useAutoRead({
          flow: 'scrolled',
          blocked,
          atEnd,
          containerRef: { current: container },
          onNextPage: vi.fn(),
          onChangeFlow: vi.fn(),
        }),
      { initialProps: { blocked: false, atEnd: false } },
    )

    act(() => result.current.start())
    expect(result.current.paused).toBe(false)

    // Small touch jitter (< 10px) does NOT pause.
    act(() => {
      container.dispatchEvent(makeTouchEvent('touchstart', 100, 100))
      container.dispatchEvent(makeTouchEvent('touchmove', 104, 105))
      container.dispatchEvent(makeTouchEvent('touchend', 104, 105))
    })
    expect(result.current.paused).toBe(false)

    // Deliberate touch drag (>= 10px) pauses.
    act(() => {
      container.dispatchEvent(makeTouchEvent('touchstart', 100, 100))
      container.dispatchEvent(makeTouchEvent('touchmove', 100, 118))
      container.dispatchEvent(makeTouchEvent('touchend', 100, 118))
    })
    expect(result.current.paused).toBe(true)

    // Resume, then wheel pauses.
    act(() => result.current.togglePause())
    act(() => container.dispatchEvent(new Event('wheel')))
    expect(result.current.paused).toBe(true)

    // Resume, then blocked pauses.
    act(() => result.current.togglePause())
    rerender({ blocked: true, atEnd: false })
    expect(result.current.paused).toBe(true)

    // Unblock & resume, then visibility hidden pauses.
    rerender({ blocked: false, atEnd: false })
    act(() => result.current.togglePause())
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' })
    act(() => document.dispatchEvent(new Event('visibilitychange')))
    expect(result.current.paused).toBe(true)

    // Visible & resume, then atEnd pauses.
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
    act(() => result.current.togglePause())
    rerender({ blocked: false, atEnd: true })
    expect(result.current.paused).toBe(true)
  })
})
