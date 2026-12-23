// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ReaderSession } from '../../engine/reader'
import { bindReaderInput, type ReaderInputState } from './useReaderInput'

afterEach(() => {
  document.body.replaceChildren()
  vi.restoreAllMocks()
})

function setup(overrides: Partial<ReaderInputState> = {}) {
  const root = document.createElement('div')
  document.body.append(root)
  const state: ReaderInputState = {
    flow: 'paginated',
    blocked: false,
    leave: vi.fn(),
    lookup: null,
    tools: false,
    blank: vi.fn(),
    ...overrides,
  }
  const session = {
    next: vi.fn(),
    prev: vi.fn(),
    returnFromLink: vi.fn(() => false),
  } as unknown as ReaderSession
  const close = vi.fn()
  const showTools = vi.fn()
  const input = bindReaderInput({
    view: window,
    root,
    getState: () => state,
    getSession: () => session,
    getActiveDoc: () => document,
    close,
    showTools,
  })
  return { root, state, session, close, showTools, input }
}

describe('bindReaderInput', () => {
  it('handles pagination keys, menu toggle, and ignores input targets', () => {
    const { state, session, close, input } = setup()
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', cancelable: true }))
    expect(close).toHaveBeenCalledTimes(1)
    expect(session.next).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', cancelable: true }))
    expect(session.prev).toHaveBeenCalledTimes(1)

    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', cancelable: true }))
    expect(state.blank).toHaveBeenCalledTimes(1)

    const field = document.createElement('input')
    document.body.append(field)
    field.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, cancelable: true }))
    expect(session.next).toHaveBeenCalledTimes(1)
    input.dispose()
  })

  it('throttles paginated wheel turns and bypasses scrolled flow', () => {
    let now = 1000
    vi.spyOn(performance, 'now').mockImplementation(() => now)
    const { root, state, session, close, input } = setup()

    root.dispatchEvent(new WheelEvent('wheel', { deltaY: 20, cancelable: true }))
    expect(close).toHaveBeenCalledTimes(1)
    expect(session.next).toHaveBeenCalledTimes(1)

    now = 1100
    root.dispatchEvent(new WheelEvent('wheel', { deltaY: 20, cancelable: true }))
    expect(session.next).toHaveBeenCalledTimes(1)

    now = 1400
    root.dispatchEvent(new WheelEvent('wheel', { deltaY: -20, cancelable: true }))
    expect(session.prev).toHaveBeenCalledTimes(1)

    state.flow = 'scrolled'
    now = 2000
    root.dispatchEvent(new WheelEvent('wheel', { deltaY: 40, cancelable: true }))
    expect(session.next).toHaveBeenCalledTimes(1)
    input.dispose()
  })

  it('toggles blank only when clicking the outer margin root directly while unblocked', () => {
    const { root, state, input } = setup()
    const child = document.createElement('div')
    root.append(child)
    child.click()
    expect(state.blank).not.toHaveBeenCalled()
    root.click()
    expect(state.blank).toHaveBeenCalledTimes(1)
    state.blocked = true
    root.click()
    expect(state.blank).toHaveBeenCalledTimes(1)
    input.dispose()
  })
})
