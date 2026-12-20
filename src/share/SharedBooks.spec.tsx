// @vitest-environment jsdom
import { invoke } from '@tauri-apps/api/core'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { InvalidBook } from '../library/data'
import type { ShelfAccess } from '../library/shelfEdit'
import { SharedBooks } from './SharedBooks'

vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke: vi.fn() }))

const ipc = vi.mocked(invoke)
const book = { id: 'abc', name: '海.txt', size: 3 }
const apply = vi.fn<ShelfAccess['apply']>()
function view(profile: ShelfAccess['profile'] = 'ja') {
  return render(<SharedBooks shelf={{ profile, books: [], apply }} />)
}
beforeEach(() => {
  Object.assign(HTMLDialogElement.prototype, {
    showModal(this: HTMLDialogElement) {
      this.open = true
    },
    close(this: HTMLDialogElement) {
      this.open = false
    },
  })
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

it('confirms the destination and imports one file while handling duplicates, errors and invalid shares', async () => {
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
  view()
  const user = userEvent.setup()
  await screen.findByText('导入到日语书架')
  expect(apply).not.toHaveBeenCalled()
  await user.click(screen.getByText('导入'))
  await screen.findByText('完成')
  expect(screen.getByText(/书架已有相同文件/)).toBeTruthy()
  expect(screen.getByText(/书籍损坏/)).toBeTruthy()
  expect(screen.getByText(/32 MiB/)).toBeTruthy()
  expect(apply).toHaveBeenCalledTimes(2)
  expect(apply.mock.calls[0][0]).toMatchObject({
    kind: 'upload',
    file: { name: '海.txt', size: 3, type: 'text/plain' },
  })
  expect(ipc.mock.calls.filter(([cmd]) => cmd === 'shared_remove')).toHaveLength(4)
})

it('picks up a warm notification, allows switching shelves and clears a dismissed file without reading it', async () => {
  ipc
    .mockResolvedValueOnce([])
    .mockResolvedValueOnce([book])
    .mockResolvedValueOnce([book])
    .mockResolvedValueOnce(undefined)
    .mockResolvedValueOnce([])
  const first = view()
  fireEvent(window, new Event('shared-books'))
  await screen.findByText('海.txt')
  fireEvent.click(screen.getByRole('button', { name: '关闭' }))
  expect(ipc).not.toHaveBeenCalledWith('shared_remove', expect.anything())
  first.unmount()
  view('en')
  await screen.findByText('导入到英语书架')
  fireEvent.click(screen.getByText('忽略'))
  await waitFor(() => expect(ipc).toHaveBeenCalledWith('shared_remove', { id: 'abc' }))
  expect(apply).not.toHaveBeenCalled()
})

it('retains a staged copy on transient storage failure', async () => {
  ipc.mockResolvedValueOnce([book]).mockResolvedValueOnce([1, 2, 3])
  apply.mockRejectedValueOnce(new Error('disk full'))
  view()
  fireEvent.click(await screen.findByText('导入'))
  await screen.findByText(/保存失败/)
  expect(ipc).toHaveBeenLastCalledWith('shared_read', { profile: 'ja', id: 'abc', offset: 0 })
})
