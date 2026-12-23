// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ShelfRefreshState } from '../extensions/types'
import { type Book, settings } from './data'
import { Shelf } from './Shelf'

let refreshOverride: ShelfRefreshState | null | undefined

vi.mock('../extensions/host', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../extensions/host')>()
  return {
    ...actual,
    useShelfRefresh: (params: Parameters<typeof actual.useShelfRefresh>[0]) => {
      const fallback = actual.useShelfRefresh(params)
      return refreshOverride !== undefined ? refreshOverride : fallback
    },
  }
})

afterEach(() => {
  refreshOverride = undefined
  cleanup()
  vi.restoreAllMocks()
})

const books: Book[] = [
  {
    id: 'alice',
    title: 'Alice’s Adventures in Wonderland',
    author: 'Lewis Carroll',
    profile: 'en',
    sample: 'alice',
    edition: 'complete',
    format: 'txt',
    progress: 0,
    cfi: '',
    bookmarks: [],
    chapters: 12,
  },
  {
    id: 'gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    profile: 'en',
    sample: 'gatsby',
    format: 'txt',
    progress: 0,
    cfi: '',
    bookmarks: [],
  },
]

function renderShelf(scrollTop = 0) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  const result = render(
    <QueryClientProvider client={client}>
      <div className="tab-page" data-testid="tab-page">
        <div className="library">
          <Shelf
            editShelf={vi.fn()}
            switchLanguage={vi.fn()}
            books={books}
            open={vi.fn()}
            add={async () => {}}
            remove={vi.fn()}
            restoreClassic={vi.fn()}
            prefs={settings.parse({ profile: 'en' })}
            change={vi.fn()}
          />
        </div>
      </div>
    </QueryClientProvider>,
  )
  const page = screen.getByTestId('tab-page')
  Object.defineProperty(page, 'scrollTop', { value: scrollTop, configurable: true, writable: true })
  const root = result.container.querySelector('.shelf-root') as HTMLElement
  return { root, page }
}

function drag(target: HTMLElement, from: [number, number], to: [number, number]) {
  fireEvent.touchStart(target, { touches: [{ clientX: from[0], clientY: from[1] }] })
  fireEvent.touchMove(target, { touches: [{ clientX: to[0], clientY: to[1] }] })
  fireEvent.touchEnd(target)
}

describe('Shelf excerpt badges', () => {
  it('shows 精选试读 on non-full sample books and keeps full classics clean', () => {
    renderShelf()
    const aliceCard = screen.getByRole('button', { name: /^Alice’s Adventures in Wonderland/ })
    const gatsbyCard = screen.getByRole('button', { name: /^The Great Gatsby/ })
    expect(within(aliceCard).queryByText('精选试读')).toBeNull()
    expect(within(gatsbyCard).getByText('精选试读')).toBeTruthy()
  })
})

describe('Shelf refresh extension slot', () => {
  it('renders no refresh bar or pull indicator when no extension is provided', () => {
    const { root } = renderShelf()
    expect(document.querySelector('[data-shelf-refresh-bar]')).toBeNull()
    drag(root, [100, 100], [100, 180])
    expect(document.querySelector('[data-shelf-refresh-bar]')).toBeNull()
  })

  it('renders a thin progress bar while working and ignores pull triggers during work', () => {
    const trigger = vi.fn()
    refreshOverride = {
      active: true,
      status: 'working',
      label: '正在同步',
      trigger,
    }
    const { root } = renderShelf()

    const bar = screen.getByRole('progressbar', { name: '正在同步' })
    expect(bar.getAttribute('data-state')).toBe('working')
    drag(root, [100, 100], [100, 190])
    expect(trigger).not.toHaveBeenCalled()
  })

  it('triggers refresh when pulled down past threshold at scrollTop 0 and ignores non-top or short pulls', () => {
    const trigger = vi.fn()
    refreshOverride = {
      active: true,
      status: 'idle',
      pullLabel: '下拉同步',
      releaseLabel: '松开同步',
      trigger,
    }
    const { root, page } = renderShelf(0)

    // Idle renders no progress bar
    expect(document.querySelector('[data-shelf-refresh-bar]')).toBeNull()

    // Short pull below threshold does not trigger
    drag(root, [100, 100], [100, 140])
    expect(trigger).not.toHaveBeenCalled()

    // Horizontal swipe does not trigger
    drag(root, [100, 100], [180, 120])
    expect(trigger).not.toHaveBeenCalled()

    // Upward scroll does not trigger
    drag(root, [100, 160], [100, 80])
    expect(trigger).not.toHaveBeenCalled()

    // Pull when scrolled down does not trigger
    page.scrollTop = 40
    drag(root, [100, 100], [100, 180])
    expect(trigger).not.toHaveBeenCalled()

    // Pull at scrollTop 0 past 56px triggers refresh
    page.scrollTop = 0
    fireEvent.touchStart(root, { touches: [{ clientX: 100, clientY: 100 }] })
    fireEvent.touchMove(root, { touches: [{ clientX: 100, clientY: 164 }] })
    expect(screen.getByText('松开同步')).toBeTruthy()
    fireEvent.touchEnd(root)
    expect(trigger).toHaveBeenCalledTimes(1)
  })

  it('shows a lightweight clickable error hint without opening a modal automatically', () => {
    const openStatus = vi.fn()
    refreshOverride = {
      active: true,
      status: 'error',
      message: '请检查网络。连上后会重试。',
      trigger: vi.fn(),
      openStatus,
    }
    renderShelf()

    expect(screen.queryByRole('dialog')).toBeNull()
    const bar = document.querySelector('[data-shelf-refresh-bar]')
    expect(bar?.getAttribute('data-state')).toBe('error')
    const button = screen.getByRole('button', { name: '请检查网络。连上后会重试。' })
    fireEvent.click(button)
    expect(openStatus).toHaveBeenCalledOnce()
  })
})
