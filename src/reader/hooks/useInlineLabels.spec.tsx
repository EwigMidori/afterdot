// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { InlineMarks } from '../../language/lib/inline-marks'
import { settings } from '../../library/data'
import { useInlineLabels } from './useInlineLabels'

const readerMock = vi.fn()
vi.mock('../gloss/resolve', () => ({
  createGlossReader: () => readerMock,
  shortMeaning: (value: string) => value,
}))

vi.mock('../../selection/text', () => ({
  resolveRange: () => ({ lookup: { kind: 'word', text: 'ephemeral', sentence: 'Ephemeral rain.' } }),
}))

vi.mock('../gloss/layout', () => ({
  layout: (_doc: Document, _clip: unknown, marks: InlineMarks) => ({
    readings: [],
    gloss: (mark: unknown) =>
      marks.terms.includes(mark as InlineMarks['terms'][number])
        ? {
            range: document.createRange(),
            box: { left: 10, top: 10, width: 40, height: 12, scale: 1, size: 10 },
          }
        : undefined,
  }),
}))

function mountIframe() {
  const viewport = document.createElement('div')
  const wrapper = document.createElement('div')
  const frame = document.createElement('iframe')
  wrapper.append(frame)
  viewport.append(wrapper)
  document.body.append(viewport)
  const doc = frame.contentDocument
  if (!doc) throw new Error('missing iframe document')
  doc.body.innerHTML = '<p>Ephemeral rain.</p>'
  const textNode = doc.body.querySelector('p')?.firstChild
  if (!textNode) throw new Error('missing text node')
  const marks: InlineMarks = {
    terms: [{ startContainer: textNode, startOffset: 0, endContainer: textNode, endOffset: 9 }],
    readings: [],
    native: new Set(),
  }
  return { viewport, wrapper, doc, marks }
}

function flushRaf() {
  vi.advanceTimersByTime(16)
}

beforeEach(() => {
  vi.useFakeTimers()
  readerMock.mockReset()
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) =>
    window.setTimeout(() => cb(performance.now()), 0),
  )
  vi.stubGlobal('cancelAnimationFrame', (id: number) => window.clearTimeout(id))
})

afterEach(() => {
  cleanup()
  document.body.replaceChildren()
  vi.useRealTimers()
  vi.unstubAllGlobals()
})

it('preserves mounted glosses across scroll, pause/resume, and unrelated prefs updates, and swaps atomically', async () => {
  const { viewport, wrapper, doc, marks } = mountIframe()
  readerMock.mockImplementationOnce(async (targets: Array<{ write: (v: string) => void }>) => {
    targets[0]?.write('短暂')
  })

  const client = new QueryClient()
  const basePrefs = settings.parse({ profile: 'en', flow: 'scrolled', inlineGloss: true, online: false })
  const wrapperComp = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )

  const { result, rerender } = renderHook(({ prefs, paused }) => useInlineLabels(doc, prefs, true, paused), {
    wrapper: wrapperComp,
    initialProps: { prefs: basePrefs, paused: false },
  })

  act(() => {
    result.current?.(marks)
    flushRaf()
    vi.advanceTimersByTime(150)
  })
  await act(async () => {
    await Promise.resolve()
  })

  const glossLayer = wrapper.querySelector('[data-inline-gloss]') as HTMLElement
  expect(glossLayer.textContent).toBe('短暂')
  expect(readerMock).toHaveBeenCalledTimes(1)

  // Opening and closing lookup/toolbar (paused true -> false) keeps glosses intact without re-fetching.
  rerender({ prefs: basePrefs, paused: true })
  expect(glossLayer.textContent).toBe('短暂')
  rerender({ prefs: basePrefs, paused: false })
  act(() => {
    flushRaf()
    vi.advanceTimersByTime(800)
  })
  await act(async () => {
    await Promise.resolve()
  })
  expect(glossLayer.textContent).toBe('短暂')
  expect(readerMock).toHaveBeenCalledTimes(1)

  // Unrelated prefs object change (theme/fontSize) does not wipe or re-run glosses.
  rerender({ prefs: { ...basePrefs, theme: 'paper', fontSize: 22 }, paused: false })
  act(() => {
    flushRaf()
    vi.advanceTimersByTime(800)
  })
  expect(glossLayer.textContent).toBe('短暂')
  expect(readerMock).toHaveBeenCalledTimes(1)

  // Scrolling cancels pending work without wiping existing glosses.
  act(() => {
    viewport.dispatchEvent(new Event('scroll'))
  })
  expect(glossLayer.textContent).toBe('短暂')

  // Turning inlineGloss off clears mounted glosses thoroughly.
  rerender({ prefs: { ...basePrefs, inlineGloss: false }, paused: false })
  act(() => {
    flushRaf()
  })
  expect(glossLayer.childElementCount).toBe(0)
})

it('refreshes on resume after scroll or resize while paused and clears data-unavailable on success', async () => {
  const { viewport, wrapper, doc, marks } = mountIframe()
  readerMock
    .mockImplementationOnce(async (targets: Array<{ write: (v: string) => void }>) => {
      targets[0]?.write('短暂')
    })
    .mockRejectedValueOnce(new Error('transient'))
    .mockImplementationOnce(async (targets: Array<{ write: (v: string) => void }>) => {
      targets[0]?.write('更新')
    })

  const client = new QueryClient()
  const basePrefs = settings.parse({ profile: 'en', flow: 'scrolled', inlineGloss: true, online: false })
  const wrapperComp = ({ children }: { children: React.ReactNode }) => (
    <QueryClientProvider client={client}>{children}</QueryClientProvider>
  )

  const { result, rerender } = renderHook(({ prefs, paused }) => useInlineLabels(doc, prefs, true, paused), {
    wrapper: wrapperComp,
    initialProps: { prefs: basePrefs, paused: false },
  })

  const flushLookup = async () => {
    act(() => {
      flushRaf()
      vi.advanceTimersByTime(200)
    })
    await act(async () => {
      await Promise.resolve()
    })
  }

  act(() => {
    result.current?.(marks)
  })
  await flushLookup()

  const glossLayer = wrapper.querySelector('[data-inline-gloss]') as HTMLElement
  const layer = glossLayer.parentElement as HTMLElement
  expect(readerMock).toHaveBeenCalledTimes(1)
  expect(glossLayer.textContent).toBe('短暂')

  // Scroll while paused must invalidate completedMarks so resume refreshes.
  rerender({ prefs: basePrefs, paused: true })
  act(() => {
    viewport.dispatchEvent(new Event('scroll'))
  })
  rerender({ prefs: basePrefs, paused: false })
  await flushLookup()
  expect(readerMock).toHaveBeenCalledTimes(2)
  expect(layer.dataset.unavailable).toBe('true')

  // Resize while paused must invalidate completedMarks so resume refreshes and clears data-unavailable.
  rerender({ prefs: basePrefs, paused: true })
  act(() => {
    window.dispatchEvent(new Event('resize'))
  })
  rerender({ prefs: basePrefs, paused: false })
  await flushLookup()
  expect(readerMock).toHaveBeenCalledTimes(3)
  expect(glossLayer.textContent).toBe('更新')
  expect(layer.dataset.unavailable).toBeUndefined()
})
