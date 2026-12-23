// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type Book, settings } from '../../library/data'
import { useReader } from './useReader'

const mockState = vi.hoisted(() => ({
  position: { cfi: 'c1', chapter: 'Ch 1', progress: 0, atStart: true, atEnd: false },
  session: { prev: vi.fn(), next: vi.fn() },
  onEdgeExtend: undefined as ((direction: 'prev' | 'next') => void) | undefined,
  bridgeCanExtend: vi.fn(() => true),
  bridgeExtend: vi.fn(() => true),
}))

vi.mock('./useReaderStyle', () => ({
  useReaderStyle: () => ({ style: { flow: 'paginated' }, edgeStyle: {}, furigana: 'off' }),
}))
vi.mock('./useReaderOverlays', () => ({
  useReaderOverlays: () => ({ levels: undefined, onViewport: vi.fn(), resetViewport: vi.fn() }),
}))
vi.mock('../../selection', () => ({
  clearSelection: vi.fn(),
  freezeSelection: vi.fn(),
  createSelectionBridge: () => ({
    canExtend: mockState.bridgeCanExtend,
    extend: mockState.bridgeExtend,
    reset: vi.fn(),
  }),
}))
vi.mock('./useReaderSession', () => ({
  useReaderSession: (options: {
    activeDoc: { current: Document | null }
    onEdgeExtend?: (direction: 'prev' | 'next') => void
  }) => {
    options.activeDoc.current = document
    mockState.onEdgeExtend = options.onEdgeExtend
    return {
      container: { current: null },
      session: mockState.session,
      error: '',
      setError: vi.fn(),
      position: mockState.position,
      dock: 'bottom' as const,
      setDock: vi.fn(),
    }
  },
}))

afterEach(() => {
  cleanup()
  vi.clearAllMocks()
})

const book: Book = {
  id: 'book-1',
  title: 'Sample',
  author: 'Author',
  format: 'epub',
  profile: 'en',
  progress: 0,
  cfi: 'c1',
  bookmarks: [],
}

describe('useReader edge extension boundaries', () => {
  it('blocks edge auto-extend at atStart/atEnd and follows latest position updates', () => {
    mockState.position = { cfi: 'c1', chapter: 'Ch 1', progress: 0, atStart: true, atEnd: false }
    const { result, rerender } = renderHook(() =>
      useReader({
        book,
        prefs: settings.parse({ profile: 'en' }),
        blocked: false,
        leave: vi.fn(),
        update: vi.fn(),
      }),
    )

    expect(result.current.canExtend('prev')).toBe(false)
    expect(result.current.canExtend('next')).toBe(true)
    act(() => mockState.onEdgeExtend?.('prev'))
    expect(mockState.bridgeExtend).not.toHaveBeenCalled()
    expect(mockState.session.prev).not.toHaveBeenCalled()

    mockState.position = { cfi: 'c9', chapter: 'Ch 9', progress: 1, atStart: false, atEnd: true }
    rerender()
    expect(result.current.canExtend('next')).toBe(false)
    expect(result.current.canExtend('prev')).toBe(true)
    act(() => mockState.onEdgeExtend?.('next'))
    expect(mockState.bridgeExtend).not.toHaveBeenCalled()
    expect(mockState.session.next).not.toHaveBeenCalled()

    act(() => mockState.onEdgeExtend?.('prev'))
    expect(mockState.bridgeExtend).toHaveBeenCalledTimes(1)
    expect(mockState.session.prev).toHaveBeenCalledTimes(1)
  })
})
