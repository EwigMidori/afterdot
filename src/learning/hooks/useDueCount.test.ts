// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newWord, toggleKnown, type Word } from '../word'
import { useDueCount } from './useDueCount'

const now = Date.UTC(2026, 11, 20)
function sample(due: number) {
  return newWord(
    {
      id: 'walk',
      term: 'walk',
      sentence: 'We walk home.',
      meaning: '走路',
      bookTitle: 'Sample',
      translation: '我们走回家。',
    },
    due,
  )
}
beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(now)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

it('无需用户操作，复习角标在到期时刷新，切换档案清理旧档案的计时', () => {
  const future = sample(now + 60_000)
  const later = sample(now + 2 * 60_000)
  const view = renderHook(({ words }: { words?: Word[] }) => useDueCount(words), {
    initialProps: { words: [future, later] },
  })
  expect(view.result.current).toBe(0)
  act(() => vi.advanceTimersByTime(60_000))
  expect(view.result.current).toBe(1)
  view.rerender({ words: [toggleKnown(later)] })
  expect(view.result.current).toBe(0)
  act(() => vi.advanceTimersByTime(60_000))
  expect(view.result.current).toBe(0)
  view.unmount()
  expect(vi.getTimerCount()).toBe(0)
})

it('九十天后到期时避免定时器溢出，后台恢复立即刷新', () => {
  const future = sample(now + 90 * 86_400_000)
  const { result } = renderHook(() => useDueCount([future]))
  act(() => vi.advanceTimersByTime(28 * 86_400_000))
  expect(result.current).toBe(0)
  act(() => {
    vi.setSystemTime(now + 91 * 86_400_000)
    document.dispatchEvent(new Event('visibilitychange'))
  })
  expect(result.current).toBe(1)
})
