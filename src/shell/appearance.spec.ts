// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { themes } from '../appearance/themes'
import { usePreferences } from './useSession'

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
  for (const theme of ['light', 'paper', 'sage', 'mist', 'dark'] as const) {
    act(() => prefs.result.current.change({ theme }))
    expect(document.documentElement.dataset.theme).toBe(theme)
    expect(meta.content).toBe(themes[theme].background)
    expect(postMessage).toHaveBeenLastCalledWith({
      rgb: Number.parseInt(meta.content.slice(1), 16),
      style: theme === 'dark' ? 2 : 1,
    })
  }
  postMessage.mockClear()
  document.dispatchEvent(new Event('visibilitychange'))
  expect(postMessage).toHaveBeenCalledExactlyOnceWith({ rgb: 0x191918, style: 2 })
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
