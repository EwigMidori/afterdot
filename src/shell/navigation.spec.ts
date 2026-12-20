// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { bindBack, bindReaderBack, requestBack, requestReaderBack } from './back'
import { neighbor } from './destinations'
import { completesSwipe } from './gestures'

const cleanups: Array<() => void> = []
afterEach(() => {
  for (const dispose of cleanups.splice(0)) dispose()
  document.body.replaceChildren()
})

it('面板优先于搜索，返回根书架后交还 Android', () => {
  const modal = document.createElement('dialog')
  modal.open = true
  modal.addEventListener('cancel', () => modal.remove())
  const search = document.createElement('button')
  search.dataset.dismissSearch = ''
  search.addEventListener('click', () => search.remove())
  document.body.append(search, modal)
  cleanups.push(bindBack(window, () => false))
  expect(requestBack(window)).toBe(true)
  expect(search.isConnected).toBe(true)
  expect(requestBack(window)).toBe(true)
  expect(requestBack(window)).toBe(false)
})

it('退场中的弹窗不会拦截第二次返回', () => {
  const layer = document.createElement('div')
  layer.setAttribute('inert', '')
  const button = document.createElement('button')
  button.dataset.backLayer = ''
  layer.append(button)
  document.body.append(layer)
  cleanups.push(bindBack(window, () => false))
  expect(requestBack(window)).toBe(false)
})

it('只将当前输入交给最深层的编辑器，解除监听后交还系统', () => {
  const row = document.createElement('button')
  const confirm = document.createElement('button')
  row.dataset.backLayer = ''
  confirm.dataset.backLayer = ''
  document.body.append(row, confirm)
  const collapse = vi.fn()
  row.addEventListener('click', collapse)
  confirm.addEventListener('click', () => confirm.remove())
  const dispose = bindBack(window, () => false)
  cleanups.push(dispose)
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }))
  expect(collapse).not.toHaveBeenCalled()
  window.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', altKey: true }))
  expect(collapse).toHaveBeenCalledOnce()
  dispose()
  expect(requestBack(window)).toBe(false)
})

it('按住返回只关闭一层，退出阅读时释放章节监听', () => {
  const close = vi.fn()
  const dispose = bindReaderBack(window, close)
  cleanups.push(
    dispose,
    bindBack(window, () => requestReaderBack(window)),
  )
  const key = (repeat: boolean) =>
    window.dispatchEvent(new KeyboardEvent('keydown', { key: 'BrowserBack', cancelable: true, repeat }))
  expect(key(false)).toBe(false)
  expect(key(true)).toBe(false)
  expect(close).toHaveBeenCalledOnce()
  dispose()
  expect(key(false)).toBe(true)
})

it('短距离快划或足够远的水平拖动可切换，滚动和误触保留当前页', () => {
  expect(completesSwipe(-45, 5, 70, 390)).toBe(true)
  expect(completesSwipe(95, 5, 500, 390)).toBe(true)
  expect(completesSwipe(42, 5, 500, 390)).toBe(false)
  expect(completesSwipe(-140, 125, 200, 390)).toBe(false)
  expect(completesSwipe(29, 0, 30, 390)).toBe(false)
})

it('主导航以书架、复习、设置顺序左右滑动，边界停止', () => {
  expect(neighbor('shelf', 120)).toBeUndefined()
  expect(neighbor('shelf', -120)).toBe('review')
  expect(neighbor('review', -120)).toBe('settings')
  expect(neighbor('settings', 120)).toBe('review')
  expect(neighbor('settings', -120)).toBeUndefined()
})
