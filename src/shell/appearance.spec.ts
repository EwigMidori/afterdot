// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { themes } from '../appearance/themes'
import { settings } from '../library/data'
import { shouldPreventSelectAll, usePreferences } from './useSession'

const storage: Storage = {
  length: 0,
  getItem: vi.fn(() => null),
  key: vi.fn(),
  setItem: vi.fn(),
  removeItem: vi.fn(),
  clear: vi.fn(),
}

afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  document.head.querySelector('meta[name=theme-color]')?.remove()
  document.documentElement.removeAttribute('data-theme')
  vi.unstubAllGlobals()
})

it('启动、切换主题和回到前台时按当前纸色更新原生窗口', () => {
  const postMessage = vi.fn()
  vi.stubGlobal('webkit', { messageHandlers: { afterdotAppearance: { postMessage } } })
  const meta = document.createElement('meta')
  meta.name = 'theme-color'
  document.head.append(meta)
  vi.mocked(storage.getItem).mockReturnValue(JSON.stringify({ profile: 'en', theme: 'dark' }))
  const prefs = renderHook(() => usePreferences(storage, document))
  expect(postMessage).toHaveBeenLastCalledWith({ rgb: 0x191918, style: 2 })
  for (const theme of ['light', 'paper', 'sage', 'mist', 'dark', 'oled'] as const) {
    act(() => prefs.result.current.change({ theme }))
    expect(document.documentElement.dataset.theme).toBe(theme)
    expect(meta.content).toBe(themes[theme].background)
    expect(postMessage).toHaveBeenLastCalledWith({
      rgb: Number.parseInt(meta.content.slice(1), 16),
      style: theme === 'dark' || theme === 'oled' ? 2 : 1,
    })
  }
  postMessage.mockClear()
  document.dispatchEvent(new Event('visibilitychange'))
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ rgb: 0x000000, style: 2 })
  prefs.unmount()
  document.dispatchEvent(new Event('visibilitychange'))
  expect(postMessage).toHaveBeenCalledTimes(1)
})

it('初次设置跟随系统，选择书架后保留主题', () => {
  const postMessage = vi.fn()
  vi.stubGlobal('webkit', { messageHandlers: { afterdotAppearance: { postMessage } } })
  const scheme = Object.assign(new EventTarget(), { matches: true })
  vi.stubGlobal('matchMedia', () => scheme)
  const prefs = renderHook(() => usePreferences(storage, document))
  expect(postMessage).toHaveBeenLastCalledWith({ rgb: 0x191918, style: 0 })
  act(() => {
    scheme.matches = false
    scheme.dispatchEvent(new Event('change'))
  })
  expect(postMessage).toHaveBeenLastCalledWith({ rgb: 0xfaf9f6, style: 0 })
  act(() => prefs.result.current.change({ profile: 'en' }))
  expect(postMessage).toHaveBeenLastCalledWith({ rgb: 0xfaf9f6, style: 1 })
})

it('keeps nightImages optional with dim default in UI, accepts oled, and guards Ctrl/Cmd+A on app chrome only', () => {
  expect(settings.parse({ profile: 'en' }).nightImages).toBeUndefined()
  expect(settings.parse({ profile: 'en', theme: 'oled', nightImages: 'invert' })).toMatchObject({
    theme: 'oled',
    nightImages: 'invert',
  })

  const shellButton = document.createElement('button')
  const input = document.createElement('input')
  const note = document.createElement('div')
  note.className = 'annotation'
  const noteText = document.createElement('p')
  note.append(noteText)
  document.body.append(shellButton, input, note)

  const keyFor = (target: EventTarget, key = 'a') => {
    const event = new KeyboardEvent('keydown', { key, ctrlKey: true, cancelable: true })
    Object.defineProperty(event, 'target', { value: target })
    return event
  }
  expect(shouldPreventSelectAll(keyFor(shellButton))).toBe(true)
  expect(shouldPreventSelectAll(keyFor(input))).toBe(false)
  expect(shouldPreventSelectAll(keyFor(noteText))).toBe(false)
  expect(shouldPreventSelectAll(keyFor(shellButton, 'c'))).toBe(false)
  shellButton.remove()
  input.remove()
  note.remove()
})
