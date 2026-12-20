// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { settings } from '../library/data'
import { BackupDialog } from './BackupDialog'
import { exportBackup, restoreBackup, reviewBackup } from './lib/device'
import { BackupError, readManifest } from './lib/manifest'

vi.mock('./lib/device', () => ({
  exportBackup: vi.fn(),
  reviewBackup: vi.fn(),
  restoreBackup: vi.fn(),
}))

const preferences = settings.parse({ profile: 'en' })
function open() {
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <BackupDialog prefs={preferences} close={vi.fn()} />
    </QueryClientProvider>,
  )
  const file = new File(['contents'], 'afterdot.zip', { type: 'application/zip' })
  const user = userEvent.setup()
  const upload = () => user.upload(screen.getByLabelText('选择备份文件'), file)
  return { user, upload }
}

beforeEach(() => {
  // jsdom implements the element but omits its modal methods.
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    value: function (this: HTMLDialogElement) {
      this.open = true
    },
    configurable: true,
  })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    value: function (this: HTMLDialogElement) {
      this.open = false
    },
    configurable: true,
  })
  const library = { books: [], words: [], familiar: ['water'] }
  vi.mocked(reviewBackup).mockResolvedValue({
    info: readManifest({
      format: 'Afterdot',
      version: 1,
      createdAt: '2026-12-01T08:05:00.000Z',
      preferences,
      last: null,
      libraries: { en: library, ja: library },
      cache: [],
    }),
    files: new Map(),
  })
})
afterEach(() => {
  cleanup()
  vi.resetAllMocks()
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'showModal')
  Reflect.deleteProperty(HTMLDialogElement.prototype, 'close')
})

it('先预览两份语言档案，取消或只点继续均不会替换', async () => {
  const { user, upload } = open()
  await upload()
  expect(await screen.findByRole('dialog', { name: '恢复预览' })).toBeTruthy()
  expect(screen.getAllByText('0 本书 · 0 个词条 · 1 个熟词')).toHaveLength(2)
  await user.click(screen.getByRole('button', { name: '继续恢复' }))
  await user.click(screen.getByRole('button', { name: '取消' }))
  expect(restoreBackup).not.toHaveBeenCalled()
  expect(screen.getByRole('button', { name: '从备份恢复' })).toBeTruthy()
})

it('二次确认后才提交替换并显示失败反馈', async () => {
  const { user, upload } = open()
  vi.mocked(restoreBackup).mockRejectedValueOnce(new BackupError('restore'))
  await upload()
  await user.click(await screen.findByRole('button', { name: '继续恢复' }))
  expect(restoreBackup).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: '确认替换' }))
  expect((await screen.findByRole('alert')).textContent).toContain('已保留原数据')
  expect(restoreBackup).toHaveBeenCalledOnce()
})

it('损坏文件不进入替换流程，可以继续导出完整备份', async () => {
  const { user, upload } = open()
  vi.mocked(reviewBackup).mockRejectedValueOnce(new BackupError('archive'))
  vi.mocked(exportBackup).mockResolvedValueOnce('saved')
  await upload()
  expect((await screen.findByRole('alert')).textContent).toContain('数据已损坏')
  await user.click(screen.getByRole('button', { name: /导出完整备份/ }))
  expect(await screen.findByText('完整备份已保存')).toBeTruthy()
  expect(restoreBackup).not.toHaveBeenCalled()
})
