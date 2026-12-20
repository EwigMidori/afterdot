// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { invoke } from '@tauri-apps/api/core'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StrictMode } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { InvalidBook, importFile } from '../library/data'
import type { ShelfAccess } from '../library/shelfEdit'
import { SharedBooks } from './SharedBooks'

vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke: vi.fn() }))
vi.mock('../library/data', () => ({ importFile: vi.fn(), InvalidBook: class extends Error {} }))
const ipc = vi.mocked(invoke)
const book = { id: 'abc', name: '海.txt', size: 3 }
const apply = vi.fn<ShelfAccess['apply']>()
function deferred<T>() {
  let resolve!: (value: T) => void
  const promise = new Promise<T>((done) => {
    resolve = done
  })
  return { promise, resolve }
}
function fixture(paused = false) {
  const client = new QueryClient()
  function host(profile: ShelfAccess['profile'], paused = false) {
    return (
      <StrictMode>
        <QueryClientProvider client={client}>
          <SharedBooks shelf={{ profile, books: [], apply }} paused={paused} />
        </QueryClientProvider>
      </StrictMode>
    )
  }
  const view = render(host('ja', paused))
  return { change: (profile: ShelfAccess['profile'], paused = false) => view.rerender(host(profile, paused)) }
}
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
  vi.resetAllMocks()
})

it('announces a committed share after returning from the background and counts only visible time', async () => {
  vi.useFakeTimers()
  const hidden = vi.spyOn(document, 'hidden', 'get').mockReturnValue(true)
  ipc
    .mockResolvedValueOnce([book])
    .mockResolvedValueOnce([1, 2, 3])
    .mockResolvedValueOnce(undefined)
    .mockResolvedValue([])
  apply.mockResolvedValueOnce(undefined)
  fixture()
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20000)
  })
  const status = screen.getByRole('status')
  expect(status.textContent).toBe('')
  expect(ipc).toHaveBeenCalledWith('shared_remove', { id: book.id })
  hidden.mockReturnValue(false)
  fireEvent(document, new Event('visibilitychange'))
  expect(status.textContent).toContain('海.txt')
  expect(status.textContent).toContain('日语书架 · 已导入 1 本')
  expect(status.getAttribute('aria-live')).toBe('polite')
  expect(status.getAttribute('aria-atomic')).toBe('true')
  expect(status.querySelector('.lucide-circle-check')).toBeTruthy()
  fireEvent(window, new Event('pagehide'))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(20000)
  })
  fireEvent(window, new Event('pageshow'))
  await act(async () => {
    await vi.advanceTimersByTimeAsync(5999)
  })
  expect(status.textContent).toContain('海.txt')
  await act(async () => {
    await vi.advanceTimersByTimeAsync(1)
  })
  expect(status.textContent).toBe('')
  expect(apply).toHaveBeenCalledTimes(1)
})

it('only shows a success check after a successful write, never for duplicates', async () => {
  ipc.mockResolvedValueOnce([book]).mockResolvedValueOnce([]).mockResolvedValueOnce(undefined)
  fixture()
  await screen.findByText(/已跳过 1 本重复书籍/)
  expect(screen.getByRole('status').querySelector('.lucide-circle-check')).toBeNull()
  expect(apply).not.toHaveBeenCalled()
})

it('automatically handles duplicates, corrupt and unsupported files without opening a modal', async () => {
  ipc
    .mockResolvedValueOnce([
      book,
      { ...book, id: 'b', name: 'copy.txt' },
      { ...book, id: 'c', name: 'broken.epub' },
      { id: 'd', name: 'error.invalid', size: 0 },
    ])
    .mockResolvedValueOnce([1, 2, 3])
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce([0, 0, 0])
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce(undefined)
  apply.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new InvalidBook())
  fixture()
  await screen.findByText('日语书架 · 已导入 1 本 · 已跳过 1 本重复书籍 · 2 个文件损坏或格式有误')
  expect(screen.queryByRole('dialog')).toBeNull()
  expect(screen.queryByRole('button')).toBeNull()
  expect(apply).toHaveBeenCalledTimes(2)
  expect(apply.mock.calls[0][0]).toMatchObject({
    kind: 'upload',
    file: { name: '海.txt', size: 3, type: 'text/plain' },
  })
  expect(ipc.mock.calls.filter(([cmd]) => cmd === 'shared_remove')).toHaveLength(4)
})

it('drains a warm arrival during an existing import without reentry on focus or rerender', async () => {
  const pending = deferred<void>()
  ipc
    .mockResolvedValueOnce([book])
    .mockResolvedValueOnce([1, 2, 3])
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce([book, { ...book, id: 'b' }])
    .mockResolvedValueOnce([4, 5, 6])
    .mockResolvedValueOnce(undefined)
  apply.mockReturnValueOnce(pending.promise).mockResolvedValueOnce(undefined)
  const { change } = fixture()
  await waitFor(() => expect(apply).toHaveBeenCalledTimes(1))
  change('ja')
  fireEvent(window, new Event('shared-books'))
  fireEvent(window, new Event('focus'))
  fireEvent(document, new Event('visibilitychange'))
  expect(ipc).toHaveBeenCalledTimes(2)
  pending.resolve()
  await screen.findByText(/已导入 2 本/)
  expect(apply).toHaveBeenCalledTimes(2)
})

it('keeps a file after a transient error and retries only on request', async () => {
  ipc.mockResolvedValueOnce([book]).mockResolvedValueOnce([1, 2, 3])
  apply.mockRejectedValueOnce(new Error('disk full'))
  const { change } = fixture()
  await screen.findByText(/待重试/)
  expect(screen.getByRole('status').querySelector('.lucide-circle-check')).toBeNull()
  change('ja')
  expect(ipc).toHaveBeenLastCalledWith('shared_read', { profile: 'ja', id: 'abc', offset: 0 })
  ipc.mockResolvedValueOnce([book]).mockResolvedValueOnce([1, 2, 3]).mockResolvedValueOnce(undefined)
  fireEvent.click(screen.getByText('重试'))
  await screen.findByText(/已导入 1 本/)
  expect(ipc).toHaveBeenLastCalledWith('shared_remove', { id: book.id })
})

it('waits for replacement and routes a pinned file to its original shelf', async () => {
  ipc
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([{ ...book, profile: 'ja' }])
    .mockResolvedValueOnce([1, 2, 3])
    .mockResolvedValueOnce(undefined)
  const { change } = fixture(true)
  expect(ipc).not.toHaveBeenCalled()
  change('en')
  await waitFor(() => expect(ipc).toHaveBeenCalledWith('shared_list', { profile: 'en', skip: [] }))
  fireEvent(window, new Event('pageshow'))
  await screen.findByText('日语书架 · 已导入 1 本')
  expect(apply).not.toHaveBeenCalled()
  expect(importFile).toHaveBeenCalledWith(
    expect.objectContaining({ name: '海.txt' }),
    'ja',
    expect.anything(),
  )
})

it('orders profile updates and leaves in-flight files on disk after cancellation', async () => {
  const pending = deferred<unknown>()
  ipc.mockReturnValueOnce(pending.promise).mockResolvedValueOnce([])
  const { change } = fixture()
  await waitFor(() => expect(ipc).toHaveBeenCalledTimes(1))
  change('en')
  expect(ipc).toHaveBeenCalledTimes(1)
  pending.resolve([book])
  await waitFor(() => expect(ipc).toHaveBeenLastCalledWith('shared_list', { profile: 'en', skip: [] }))
  expect(ipc).toHaveBeenCalledTimes(2)
  expect(apply).not.toHaveBeenCalled()
})

it('moves past a full page of failed files without deleting them or polling indefinitely', async () => {
  const blocked = Array.from({ length: 10 }, (_, i) => ({ ...book, id: String(i) }))
  ipc.mockResolvedValueOnce(blocked)
  for (const _ of blocked) ipc.mockRejectedValueOnce(new Error('read failed'))
  ipc.mockResolvedValueOnce([book]).mockResolvedValueOnce([1, 2, 3]).mockResolvedValueOnce(undefined)
  fixture()
  await screen.findByText('日语书架 · 已导入 1 本 · 10 个文件待重试')
  expect(ipc).toHaveBeenCalledWith('shared_list', { profile: 'ja', skip: blocked.map(({ id }) => id) })
  expect(ipc.mock.calls.filter(([cmd]) => cmd === 'shared_remove')).toEqual([
    ['shared_remove', { id: book.id }],
  ])
  expect(ipc.mock.calls.filter(([cmd]) => cmd === 'shared_list')).toHaveLength(2)
})
