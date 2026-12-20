// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { invoke } from '@tauri-apps/api/core'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import type { ShelfAccess } from '../library/shelfEdit'
import { WifiTransfer } from './WifiTransfer'

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }))
const ipc = vi.mocked(invoke)
const ticket = { sessionId: '0123456789abcdef', code: '012345', address: 'http://192.168.1.8:50101' }
const name = '吾輩は猫である.epub'

function Host({ apply }: Pick<ShelfAccess, 'apply'>) {
  const [show, setShow] = useState(true)
  return show ? (
    <WifiTransfer shelf={{ profile: 'ja', books: [], apply }} close={() => setShow(false)} />
  ) : null
}

function fixture() {
  const add = vi.fn<ShelfAccess['apply']>().mockResolvedValue(undefined)
  const user = userEvent.setup()
  const client = new QueryClient({
    defaultOptions: { mutations: { networkMode: 'always' }, queries: { networkMode: 'always' } },
  })
  const view = render(
    <QueryClientProvider client={client}>
      <Host apply={add} />
    </QueryClientProvider>,
  )
  return { add, user, view }
}

beforeEach(() => {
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
  // React Query schedules the final stop mutation as the sheet is unmounted.
  await new Promise((resolve) => setTimeout(resolve, 0))
  ipc.mockReset()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

it('显示临时地址和接收码，关闭弹窗会停止接收', async () => {
  ipc.mockResolvedValueOnce(ticket).mockResolvedValueOnce({ stage: 'waiting', seconds: 900 })
  const { add, user } = fixture()
  await screen.findByText(ticket.address)
  expect(screen.getByText(ticket.code)).toBeTruthy()
  await screen.findByText(/15:00/)
  await user.click(screen.getByRole('button', { name: '关闭' }))
  await waitFor(() => expect(ipc).toHaveBeenCalledWith('wifi_stop', { sessionId: ticket.sessionId }))
  expect(add).not.toHaveBeenCalled()
})

it.each([
  [{ kind: 'offline' }, '未找到可用的 IPv4 连接'],
  [{ kind: 'no_private_ipv4' }, '没有可用的私有 IPv4 地址'],
  [{ kind: 'route', osCode: 50 }, 'route 50'],
  [{ kind: 'bind', osCode: 49 }, 'bind 49'],
])('显示启动故障 %j 并可重试', async (failure, message) => {
  ipc.mockRejectedValueOnce(failure).mockResolvedValueOnce(ticket).mockResolvedValueOnce({
    stage: 'waiting',
    seconds: 900,
  })
  const { user } = fixture()
  expect((await screen.findByRole('alert')).textContent).toContain(message)
  await user.click(screen.getByRole('button', { name: '重新接收' }))
  await screen.findByText(ticket.address)
})

it('关闭后才返回的启动结果也会释放网络监听', async () => {
  let complete: (value: unknown) => void = () => {
    throw new Error('startup missing')
  }
  ipc.mockReturnValueOnce(
    new Promise<unknown>((resolve) => {
      complete = resolve
    }),
  )
  const { view } = fixture()
  await waitFor(() => expect(ipc).toHaveBeenCalledWith('wifi_start'))
  view.unmount()
  complete(ticket)
  await waitFor(() => expect(ipc).toHaveBeenCalledWith('wifi_stop', { sessionId: ticket.sessionId }))
})

it('切入后台释放接收码并关闭弹窗', async () => {
  ipc.mockResolvedValueOnce(ticket).mockResolvedValueOnce({ stage: 'waiting', seconds: 300 })
  const { add } = fixture()
  await screen.findByText(ticket.address)
  window.dispatchEvent(new Event('pagehide'))
  await waitFor(() => expect(ipc).toHaveBeenCalledWith('wifi_stop', { sessionId: ticket.sessionId }))
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(add).not.toHaveBeenCalled()
})

const ready = (name: string, size: number, request = 1) => ({
  stage: 'ready',
  request,
  operation: { kind: 'upload', name, size },
})
it.each([
  [name, 'application/epub+zip'],
  ['海.txt', 'text/plain'],
  ['Alice.MOBI', 'application/x-mobipocket-ebook'],
  ['アリス.azw3', 'application/vnd.amazon.ebook'],
])('自动分片导入 %s，保存后通知发送端并继续接收', async (name, type) => {
  const size = 512 * 1024 + 3
  ipc
    .mockResolvedValueOnce(ticket)
    .mockResolvedValueOnce(ready(name, size))
    .mockResolvedValueOnce(new ArrayBuffer(512 * 1024))
    .mockResolvedValueOnce([1, 2, 3])
  const { add } = fixture()
  await screen.findByText(`已导入 ${name}`)
  expect(add).toHaveBeenCalledTimes(1)
  expect(add.mock.calls[0][0]).toMatchObject({ kind: 'upload', file: { name, size, type } })
  expect(ipc).toHaveBeenCalledWith('wifi_read', {
    sessionId: ticket.sessionId,
    request: 1,
    offset: 512 * 1024,
  })
  expect(ipc).toHaveBeenCalledWith('wifi_finish', {
    sessionId: ticket.sessionId,
    request: 1,
    result: { kind: 'saved' },
  })
  expect(ipc.mock.calls.map(([name]) => name)).not.toContain('wifi_stop')
})

it('接收端拒绝未知后缀，不向宿主读取文件内容', async () => {
  ipc.mockResolvedValueOnce(ticket).mockResolvedValueOnce(ready('Alice.mobi.exe', 128))
  const { add } = fixture()
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(ipc.mock.calls.map(([name]) => name)).not.toContain('wifi_read')
  expect(add).not.toHaveBeenCalled()
})

it('传输损坏时提供重试并阻止导入不完整文件', async () => {
  ipc
    .mockResolvedValueOnce(ticket)
    .mockResolvedValueOnce(ready(name, 56))
    .mockResolvedValueOnce(new ArrayBuffer(12))
  const { add } = fixture()
  expect(await screen.findByRole('alert')).toBeTruthy()
  expect(screen.getByRole('button', { name: '重新接收' })).toBeTruthy()
  expect(add).not.toHaveBeenCalled()
})

it('一批中有一项保存失败时继续处理下一本', async () => {
  const jobs = [ready('a.txt', 3, 1), ready('b.txt', 3, 2)]
  ipc.mockImplementation(async (name) => {
    if (name === 'wifi_start') return ticket
    if (name === 'wifi_poll') return jobs.shift() ?? { stage: 'waiting', seconds: 899 }
    if (name === 'wifi_read') return [1, 2, 3]
  })
  const { add } = fixture()
  add.mockRejectedValueOnce(new Error('storage'))
  await screen.findByText('已导入 b.txt', {}, { timeout: 2300 })
  expect(ipc).toHaveBeenCalledWith('wifi_finish', {
    sessionId: ticket.sessionId,
    request: 1,
    result: { kind: 'storage' },
  })
  expect(ipc).toHaveBeenCalledWith('wifi_finish', {
    sessionId: ticket.sessionId,
    request: 2,
    result: { kind: 'saved' },
  })
  expect(add).toHaveBeenCalledTimes(2)
})

it('关闭面板时中止仍在读取的操作，晚返回的数据不会写入', async () => {
  let release: (value: unknown) => void = () => {}
  ipc
    .mockResolvedValueOnce(ticket)
    .mockResolvedValueOnce(ready('a.txt', 3))
    .mockReturnValueOnce(
      new Promise((r) => {
        release = r
      }),
    )
  const { add, view } = fixture()
  await waitFor(() =>
    expect(ipc).toHaveBeenCalledWith('wifi_read', { sessionId: ticket.sessionId, request: 1, offset: 0 }),
  )
  view.unmount()
  release([1, 2, 3])
  await waitFor(() => expect(ipc).toHaveBeenCalledWith('wifi_stop', { sessionId: ticket.sessionId }))
  expect(add).not.toHaveBeenCalled()
})
