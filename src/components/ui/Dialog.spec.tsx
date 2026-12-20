// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Dialog } from './Dialog'

function Host({ busy = false }: { busy?: boolean }) {
  const [open, toggle] = useState(true)
  return (
    <>
      <button type="button" onClick={() => toggle(true)}>
        打开设置
      </button>
      {open && (
        <Dialog
          title="设置"
          close={() => {
            if (!busy) toggle(false)
          }}
        >
          <input aria-label="测试输入" id="private-entry" type="password" defaultValue="test-value" />
          <input type="file" aria-label="选择文件" />
          <textarea aria-label="粘贴文本" />
        </Dialog>
      )}
    </>
  )
}

function viewport(phone = true, reduced = false) {
  vi.stubGlobal('matchMedia', (media: string) => ({
    matches: media.includes('max-width') ? phone : media.includes('no-preference') ? !reduced : reduced,
  }))
}

function fixture() {
  const modal = screen.getByRole('dialog')
  const title = screen.getByRole('heading', { name: '设置' })
  const close = screen.getByRole('button', { name: '关闭' })
  vi.spyOn(modal, 'getBoundingClientRect').mockReturnValue(new DOMRect(8, 420, 366, 300))
  const drag = (y: number, target: Element = title) => {
    const start = {
      pointerId: 1,
      pointerType: 'touch',
      isPrimary: true,
      button: 0,
      clientX: 150,
      clientY: 515,
    }
    fireEvent.pointerDown(target, start)
    const accepted = fireEvent.touchStart(target, { touches: [{ clientY: 515 }] })
    fireEvent.pointerMove(target, { ...start, clientY: 515 + y })
    const offset = modal.style.translate
    fireEvent.pointerUp(target, { ...start, clientY: 515 + y })
    return { accepted, offset }
  }
  return { modal, title, close, drag }
}

beforeEach(() => {
  vi.useFakeTimers()
  viewport()
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true
    },
  })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = false
    },
  })
})

afterEach(async () => {
  cleanup()
  await vi.runOnlyPendingTimersAsync()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('系统文件选择器取消时保留导入面板与草稿，系统再次返回才关闭', () => {
  render(<Host />)
  const modal = screen.getByRole('dialog')
  const body = screen.getByLabelText('粘贴文本')
  fireEvent.change(body, { target: { value: 'The night train.' } })
  const chooser = screen.getByLabelText('选择文件')
  expect(fireEvent(chooser, new Event('cancel', { bubbles: true, cancelable: true }))).toBe(true)
  expect(screen.getByRole('dialog')).toBe(modal)
  expect(screen.getByDisplayValue('The night train.')).toBe(body)
  expect(fireEvent(modal, new Event('cancel', { cancelable: true }))).toBe(false)
  expect(screen.queryByRole('dialog')).toBeNull()
})

it('遮罩等到点击派发才关闭，从内部拖到外部松手保持面板', async () => {
  render(<Host />)
  const { modal, title } = fixture()
  fireEvent.pointerDown(title, { button: 0 })
  fireEvent.click(modal)
  expect(screen.getByRole('dialog')).toBe(modal)
  fireEvent.pointerDown(modal, { button: 0 })
  fireEvent.pointerUp(modal)
  expect(screen.getByRole('dialog')).toBe(modal)
  fireEvent.click(modal)
  expect(screen.queryByRole('dialog')).toBeNull()
  await act(async () => {})
  const layer = document.querySelector('[data-dialog-exit]')
  expect(layer?.getAttribute('aria-hidden')).toBe('true')
  expect(layer?.querySelector('input')?.value).toBe('')
  expect(layer?.querySelector('input')?.hasAttribute('value')).toBe(false)
  expect(document.getElementById('private-entry')).toBeNull()
  fireEvent.click(screen.getByRole('button', { name: '打开设置' }))
  expect(screen.getByRole('dialog')).toBeTruthy()
  expect(document.querySelector('[data-dialog-exit]')).toBeNull()
})

it('标题接管下拉，短拖回位，大幅拖动仅在当前点击完成后收起', async () => {
  render(<Host />)
  const { modal, close, drag } = fixture()
  expect(drag(180, close)).toEqual({ accepted: true, offset: '' })
  const pull = drag(24)
  expect(pull.accepted).toBe(false)
  expect(pull.offset).toContain('px')
  expect(modal.style.translate).toBe('')
  drag(130)
  expect(screen.getByRole('dialog')).toBe(modal)
  await act(() => vi.advanceTimersByTimeAsync(30))
  expect(screen.queryByRole('dialog')).toBeNull()
  await act(() => vi.advanceTimersByTimeAsync(240))
  expect(document.querySelector('[data-dialog-exit]')).toBeNull()
})

it('保存时父组件可以拒绝关闭，下拉、返回和关闭按钮都遵循同一个条件', async () => {
  render(<Host busy />)
  const { modal, close, drag } = fixture()
  drag(128)
  await act(() => vi.advanceTimersByTimeAsync(40))
  expect(modal.style.translate).toBe('')
  expect(fireEvent(modal, new Event('cancel', { cancelable: true }))).toBe(false)
  fireEvent.click(close)
  expect(screen.getByRole('dialog')).toBe(modal)
})

it('开启减弱动态后仍能下拉收起，省去位移和退场图层', async () => {
  viewport(true, true)
  render(<Host />)
  const { drag } = fixture()
  expect(drag(130).offset).toBe('')
  await act(() => vi.advanceTimersByTimeAsync(40))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(document.querySelector('[data-dialog-exit]')).toBeNull()
})

it('桌面端拖动标题和在表单内滚动均不触发关闭', async () => {
  viewport(false)
  render(<Host />)
  const { modal, drag } = fixture()
  expect(drag(130)).toEqual({ accepted: true, offset: '' })
  expect(drag(130, screen.getByLabelText('测试输入'))).toEqual({ accepted: true, offset: '' })
  await act(() => vi.advanceTimersByTimeAsync(40))
  expect(screen.getByRole('dialog')).toBe(modal)
})

it('遮罩阻止翻动书架，面板内部仍能滚动，拖动遮罩不会关闭', () => {
  render(<Host />)
  const { modal, title } = fixture()
  expect(fireEvent.wheel(modal, { deltaY: 35 })).toBe(false)
  expect(fireEvent.wheel(title, { deltaY: 35 })).toBe(true)
  expect(fireEvent.touchMove(modal)).toBe(false)
  expect(fireEvent.touchMove(screen.getByLabelText('测试输入'))).toBe(true)
  fireEvent.pointerDown(modal, { button: 0, clientX: 130, clientY: 182 })
  fireEvent.pointerMove(modal, { clientX: 134, clientY: 130 })
  fireEvent.click(modal)
  expect(screen.getByRole('dialog')).toBe(modal)
})
