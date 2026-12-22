// @vitest-environment jsdom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { useSpeech } from './useSpeech'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('Android 首选本地朗读，支持失败反馈、切换语言与停止', () => {
  const postMessage = vi.fn()
  vi.stubGlobal('readerSpeech', { postMessage })
  const { result, rerender, unmount } = renderHook(({ text, language }) => useSpeech(text, language), {
    initialProps: { text: '声', language: 'ja' },
  })
  expect(result.current.available).toBe(true)
  act(() => result.current.speak())
  expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ text: '声', lang: 'ja-JP' }))
  act(() => window.readerSpeech?.onmessage?.(new MessageEvent('message', { data: 'failed' })))
  expect(result.current.failed).toBe(true)
  rerender({ text: 'voice', language: 'en' })
  expect(result.current.failed).toBe(false)
  expect(postMessage).toHaveBeenLastCalledWith('stop')
  act(() => result.current.speak())
  expect(postMessage).toHaveBeenLastCalledWith(JSON.stringify({ text: 'voice', lang: 'en-US' }))
  unmount()
  expect(postMessage).toHaveBeenLastCalledWith('stop')
  expect(window.readerSpeech?.onmessage).toBeNull()
})

it('桌面使用浏览器朗读，卸载时取消语音', () => {
  const synthesis = { speak: vi.fn(), cancel: vi.fn() }
  vi.stubGlobal('speechSynthesis', synthesis)
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(readonly text: string) {}
    },
  )
  const { result, unmount } = renderHook(() => useSpeech('read', 'en'))
  act(() => result.current.speak())
  expect(synthesis.speak).toHaveBeenCalledWith(expect.objectContaining({ text: 'read', lang: 'en-US' }))
  unmount()
  expect(synthesis.cancel).toHaveBeenCalledOnce()
})

it('桌面/WebView 朗读处于 paused 状态时先 resume 再 speak', () => {
  const synthesis = { paused: true, resume: vi.fn(), speak: vi.fn(), cancel: vi.fn() }
  vi.stubGlobal('speechSynthesis', synthesis)
  vi.stubGlobal(
    'SpeechSynthesisUtterance',
    class {
      constructor(readonly text: string) {}
    },
  )
  const { result } = renderHook(() => useSpeech('hello', 'en'))
  act(() => result.current.speak())
  expect(synthesis.resume).toHaveBeenCalledOnce()
  expect(synthesis.speak).toHaveBeenCalledOnce()
  expect(synthesis.resume.mock.invocationCallOrder[0]).toBeLessThan(
    synthesis.speak.mock.invocationCallOrder[0],
  )
})
