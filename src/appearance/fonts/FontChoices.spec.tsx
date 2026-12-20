// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { readingFont } from './catalog'
import { FontChoices } from './FontChoices'
import { notoUrl } from './fontStorage'

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
const select = vi.fn()
const request = vi.fn<typeof fetch>()
const match = vi.fn().mockResolvedValue(undefined)
beforeEach(() => {
  vi.stubGlobal('fetch', request)
  vi.stubGlobal('caches', { match })
})
afterEach(() => {
  cleanup()
  client.clear()
  vi.unstubAllGlobals()
  vi.clearAllMocks()
})

it('原书保留原字体，内置正斜体可在独立章节使用绝对地址', () => {
  const base = 'https://tauri.localhost/index.html#reading'
  expect(readingFont('original', 'ja', base)).toEqual({ fontCss: '', fontFamily: '' })
  for (const face of ['serif', 'literata'] as const) {
    const { fontCss } = readingFont(face, 'en', base)
    expect(fontCss).toContain('font-style:normal')
    expect(fontCss).toContain('font-style:italic')
    expect(fontCss).toContain('https://tauri.localhost/')
  }
  expect(readingFont('custom', 'ja', base)).toEqual(readingFont('serif', 'ja', base))
})

it('Apple 宿主用 HTTPS 缓存键查找本地字体，保留档案隔离且全程离线', async () => {
  vi.stubGlobal('location', new URL('tauri://localhost/'))
  render(
    <QueryClientProvider client={client}>
      <FontChoices profile="ja" face="serif" select={select} />
    </QueryClientProvider>,
  )
  await waitFor(() => expect(match).toHaveBeenCalledTimes(2))
  expect(match.mock.calls.map(([key]) => key).sort()).toEqual([
    'https://tauri.localhost/__afterdot_fonts__/ja/custom',
    'https://tauri.localhost/__afterdot_fonts__/ja/noto',
  ])
  expect(request).not.toHaveBeenCalled()
})

it('只有点下载才会获取字体，网络故障保留导入和重试入口', async () => {
  const user = userEvent.setup()
  request.mockRejectedValueOnce(new TypeError('network down'))
  render(
    <QueryClientProvider client={client}>
      <FontChoices profile="ja" face="serif" select={select} />
    </QueryClientProvider>,
  )
  const get = screen.getByRole('button', { name: '下载Noto Serif JP' })
  await waitFor(() => expect(get.hasAttribute('disabled')).toBe(false))
  expect(request).not.toHaveBeenCalled()
  await user.click(get)
  expect(request).toHaveBeenCalledExactlyOnceWith(
    notoUrl,
    expect.objectContaining({ credentials: 'omit', referrerPolicy: 'no-referrer' }),
  )
  expect((await screen.findByRole('alert')).textContent).toContain('下载失败')
  expect(screen.getByRole('button', { name: '导入本地字体' })).toBeDefined()
  expect(screen.getByRole('button', { name: '下载Noto Serif JP' })).toBeDefined()
  expect(select).not.toHaveBeenCalled()
})

it('关闭字体面板取消在途下载，并保留原来选项', async () => {
  const user = userEvent.setup()
  request.mockImplementationOnce(
    (_, options) =>
      new Promise((_, reject) => {
        options?.signal?.addEventListener('abort', () => reject(new Error('cancelled')))
      }),
  )
  const ui = render(
    <QueryClientProvider client={client}>
      <FontChoices profile="ja" face="serif" select={select} />
    </QueryClientProvider>,
  )
  const get = screen.getByRole('button', { name: '下载Noto Serif JP' })
  await waitFor(() => expect(get.hasAttribute('disabled')).toBe(false))
  await user.click(get)
  expect((await screen.findByRole('status')).textContent).toContain('下载中')
  ui.unmount()
  expect(request.mock.calls[0][1]?.signal?.aborted).toBe(true)
  expect(select).not.toHaveBeenCalled()
})
