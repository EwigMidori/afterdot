// @vitest-environment jsdom
import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useAutoRead } from './useAutoRead'

let rafQueue: FrameRequestCallback[] = []
let rafId = 0

function flushRaf(timestamp: number) {
  const callbacks = [...rafQueue]
  rafQueue = []
  for (const cb of callbacks) cb(timestamp)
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
  it('scrolls smoothly with fractional pixel accumulation and requests/releases WakeLock', async () => {
    const release = vi.fn(async () => {})
    const request = vi.fn(async () => ({ release }))
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } })

    const container = document.createElement('div')
    Object.defineProperty(container, 'scrollHeight', { value: 2000 })
    Object.defineProperty(container, 'clientHeight', { value: 500 })
    container.scrollTop = 0

    const { result, unmount } = renderHook(() =>
      useAutoRead({
        flow: 'scrolled',
        blocked: false,
        containerRef: { current: container },
        onNextPage: vi.fn(),
        onChangeFlow: vi.fn(),
      }),
    )

    expect(result.current.active).toBe(false)
    expect(result.current.mode).toBe('scroll')

    act(() => result.current.start())
    expect(result.current.active).toBe(true)
    expect(request).toHaveBeenCalledWith('screen')

    // First frame records start time; next 500ms at 40 px/s advances scrollTop by 20px.
    act(() => {
      flushRaf(0)
      flushRaf(150)
      flushRaf(300)
      flushRaf(450)
      flushRaf(500)
    })
    expect(container.scrollTop).toBe(20)

    act(() => result.current.togglePause())
    expect(result.current.paused).toBe(true)
    await Promise.resolve()
    expect(release).toHaveBeenCalledTimes(1)

    unmount()
  })

  it('advances countdown in timed page mode and calls onNextPage at interval', () => {
    const onNextPage = vi.fn()
    const onChangeFlow = vi.fn()
    const container = document.createElement('div')

    const { result } = renderHook(() =>
      useAutoRead({
        flow: 'paginated',
        blocked: false,
        containerRef: { current: container },
        onNextPage,
        onChangeFlow,
      }),
    )

    act(() => result.current.start())
    expect(result.current.mode).toBe('page')

    // Default pageSeconds = 20s -> speed up 3 steps to 5s/p.
    act(() => {
      result.current.adjustSpeed(1)
      result.current.adjustSpeed(1)
      result.current.adjustSpeed(1)
    })
    expect(result.current.pageSeconds).toBe(5)

    act(() => {
      flushRaf(0)
      for (let t = 200; t <= 2600; t += 200) flushRaf(t)
    })
    expect(result.current.countdown).toBeCloseTo(0.52, 2)
    expect(onNextPage).not.toHaveBeenCalled()

    act(() => {
      for (let t = 2800; t <= 5000; t += 200) flushRaf(t)
    })
    expect(onNextPage).toHaveBeenCalledTimes(1)

    act(() => result.current.switchMode('scroll'))
    expect(onChangeFlow).toHaveBeenCalledWith('scrolled')
  })

  it('auto-pauses on blocked, atEnd, visibility hidden, and manual wheel/touch input', () => {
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

    // Manual wheel input pauses.
    act(() => container.dispatchEvent(new Event('wheel')))
    expect(result.current.paused).toBe(true)

    // Resume, then blocked pauses.
    act(() => result.current.togglePause())
    expect(result.current.paused).toBe(false)
    rerender({ blocked: true, atEnd: false })
    expect(result.current.paused).toBe(true)

    // Unblock & resume, then visibility hidden pauses.
    rerender({ blocked: false, atEnd: false })
    act(() => result.current.togglePause())
    expect(result.current.paused).toBe(false)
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
