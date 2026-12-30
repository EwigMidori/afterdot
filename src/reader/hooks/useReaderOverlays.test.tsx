// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { act, renderHook } from '@testing-library/react'
import type { ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { settings } from '../../library/data'
import { ReadingStudyProvider } from '../../study/ReadingStudy'

const show = vi.fn()
const pause = vi.fn()
const invalidate = vi.fn()
const dispose = vi.fn()

vi.mock('../../language/tint', () => ({
  attachReadingTint: () => ({ show, pause, invalidate, dispose }),
}))
vi.mock('../../language/lib/resources', () => ({
  languageLevels: () => ({ queryKey: ['levels'], queryFn: async () => undefined }),
  japaneseReadings: () => ({ queryKey: ['readings'], queryFn: async () => undefined }),
}))

import { useReaderOverlays } from './useReaderOverlays'

afterEach(() => {
  show.mockClear()
  pause.mockClear()
  invalidate.mockClear()
  dispose.mockClear()
})

function Wrapper({ children }: { children: ReactNode }) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  return (
    <QueryClientProvider client={client}>
      <ReadingStudyProvider words={[]} familiar={[]} save={vi.fn(async () => {})} report={vi.fn()}>
        {children}
      </ReadingStudyProvider>
    </QueryClientProvider>
  )
}

describe('useReaderOverlays blocked resume gating', () => {
  it('skips repainting beeline when toggling blocked with no scroll or resize', () => {
    const prefs = settings.parse({
      pure: false,
      profile: 'en',
      readingTint: 'beeline',
      flow: 'scrolled',
    })
    const range = document.createRange()
    const { result, rerender } = renderHook(
      ({ blocked }) =>
        useReaderOverlays({
          chapter: document,
          bookProfile: 'en',
          prefs,
          furigana: 'off',
          blocked,
          pauseLabels: blocked,
        }),
      { wrapper: Wrapper, initialProps: { blocked: false } },
    )

    act(() => result.current.onViewport(range))
    expect(show).toHaveBeenCalledTimes(1)
    show.mockClear()

    // Open and close menu/annotation with NO viewport change and NO resize -> 0 calls to show.
    rerender({ blocked: true })
    expect(pause).toHaveBeenCalledTimes(1)
    rerender({ blocked: false })
    expect(show).toHaveBeenCalledTimes(0)

    // Scroll while blocked -> resuming triggers show once.
    rerender({ blocked: true })
    act(() => result.current.onViewport(range))
    expect(show).toHaveBeenCalledTimes(0)
    rerender({ blocked: false })
    expect(show).toHaveBeenCalledTimes(1)
  })
})
