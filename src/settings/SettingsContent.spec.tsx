// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { version } from '../../package.json'
import { BackupDialog } from '../backup/BackupDialog'
import { settings } from '../library/data'
import { SettingsContent } from './SettingsContent'

const props = {
  prefs: settings.parse({ profile: 'ja', theme: 'dark' }),
  switchLanguage: vi.fn(),
  replay: vi.fn(),
  change: vi.fn(),
  familiar: [],
  saveFamiliar: vi.fn(),
}
beforeEach(() => {
  const prototype = HTMLDialogElement.prototype
  const previous = Object.getOwnPropertyDescriptors(prototype)
  Object.defineProperties(prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false
      },
    },
  })
  return () => {
    cleanup()
    for (const key of ['close', 'showModal'] as const) {
      if (previous[key]) Object.defineProperty(prototype, key, previous[key])
      else Reflect.deleteProperty(prototype, key)
    }
  }
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('shows current reading preferences and directs language and guide actions to the host', async () => {
  const user = userEvent.setup()
  render(<SettingsContent {...props} edition="离线版" />)
  const nav = within(screen.getByRole('navigation', { name: '设置选项' }))
  expect(nav.getAllByRole('heading').map((h) => h.textContent)).toEqual([
    '阅读与学习',
    '数据与隐私',
    '帮助与关于',
  ])
  const button = (name: string) => nav.getByRole('button', { name })
  expect(button('语言').textContent).toContain('简体中文 → 日语')
  expect(button('学习水平').textContent).toContain('N3')
  expect(button('阅读设置').textContent).toContain('深色 · 20')
  await user.click(button('语言'))
  await user.click(button('阅读引导'))
  expect(props.switchLanguage).toHaveBeenCalledOnce()
  expect(props.replay).toHaveBeenCalledOnce()
})

it('opens a bundled notice, offers a retry and returns one level at a time', async () => {
  const user = userEvent.setup()
  const fetchText = vi
    .fn()
    .mockResolvedValueOnce(new Response('', { status: 404 }))
    .mockResolvedValueOnce(new Response('English Wiktionary contributors'))
  vi.stubGlobal('fetch', fetchText)
  const client = new QueryClient()
  render(
    <QueryClientProvider client={client}>
      <SettingsContent {...props} edition="离线版" />
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: '关于句末' }))
  const dialog = await screen.findByRole('dialog', { name: '关于句末' })
  const button = (name: string) => within(dialog).getByRole('button', { name })
  expect(dialog.textContent).toContain(`版本 ${version} · 离线版`)
  await user.click(button('词典来源与许可'))
  await user.click(button('日英词典'))
  await screen.findByRole('alert')
  await user.click(button('重试'))
  await screen.findByText('English Wiktionary contributors')
  expect(fetchText.mock.calls[0][0].href).toBe(new URL('dicts/ja-en/LICENSE.txt', document.baseURI).href)
  fireEvent(dialog, new Event('cancel', { cancelable: true }))
  expect(dialog.getAttribute('aria-label')).toBe('词典来源与许可')
  await user.click(button('返回'))
  expect(dialog.getAttribute('aria-label')).toBe('关于句末')
  client.clear()
})

it('replaces the data section and about links when the host supplies its own controls', async () => {
  const user = userEvent.setup()
  render(
    <SettingsContent
      {...props}
      data={<div>Other data</div>}
      account={<div>Profile</div>}
      legal={<div>Terms</div>}
    />,
  )
  expect(screen.getByText('Profile')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '备份与恢复' })).toBeNull()
  await user.click(screen.getByRole('button', { name: '关于句末' }))
  expect(await screen.findByText('Terms')).toBeTruthy()
  expect(screen.queryByRole('button', { name: '隐私说明' })).toBeNull()
})

it('blocks local backup actions and dismissal while another operation is busy', async () => {
  const close = vi.fn()
  const client = new QueryClient()
  const user = userEvent.setup()
  render(
    <QueryClientProvider client={client}>
      <BackupDialog prefs={props.prefs} close={close} busy localTitle="Local" extra={<div>Extra</div>} />
    </QueryClientProvider>,
  )
  expect(screen.getByRole('heading', { name: 'Local' })).toBeTruthy()
  expect(screen.getByText('Extra')).toBeTruthy()
  for (const name of ['导出完整备份', '从备份恢复'])
    expect(screen.getByRole('button', { name }).hasAttribute('disabled')).toBe(true)
  await user.click(screen.getByRole('button', { name: '关闭' }))
  fireEvent(screen.getByRole('dialog'), new Event('cancel', { cancelable: true }))
  expect(close).not.toHaveBeenCalled()
  client.clear()
})
