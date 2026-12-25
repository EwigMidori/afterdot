// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { settings } from '../library/data'
import { ReadingStudyProvider } from '../study/ReadingStudy'
import { Annotation } from './Annotation'

beforeEach(() => {
  Object.defineProperty(window, 'matchMedia', {
    configurable: true,
    value: (query: string) => ({
      matches: query.includes('min-width:1000px'),
      media: query,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }),
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Annotation compact share icon', () => {
  it('places Share2 icon button inside header and keeps only SentenceCapture in sentence body', async () => {
    const onShareQuote = vi.fn()
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
    render(
      <QueryClientProvider client={client}>
        <ReadingStudyProvider words={[]} familiar={[]} save={vi.fn(async () => {})} report={vi.fn()}>
          <Annotation
            lookup={{
              kind: 'sentence',
              text: 'It is a truth universally acknowledged.',
              sentence: 'It is a truth universally acknowledged.',
              paragraph: 'It is a truth universally acknowledged.',
            }}
            dock="bottom"
            bookTitle="Pride and Prejudice"
            prefs={settings.parse({})}
            close={vi.fn()}
            onShareQuote={onShareQuote}
          />
        </ReadingStudyProvider>
      </QueryClientProvider>,
    )

    const aside = screen.getByLabelText('查询结果')
    const header = aside.querySelector('header')
    if (!header) throw new Error('missing annotation header')

    const shareButton = within(header).getByRole('button', { name: '分享卡片' })
    expect(shareButton.className).toContain('icon')
    expect(shareButton.textContent).toBe('')

    // No large share button left in the body below Bilingual.
    expect(screen.queryByRole('button', { name: '制作分享卡片' })).toBeNull()
    expect(screen.getByRole('button', { name: '收藏句子' })).toBeTruthy()

    const user = userEvent.setup()
    await user.click(shareButton)
    expect(onShareQuote).toHaveBeenCalledWith({
      quote: 'It is a truth universally acknowledged.',
      translation: undefined,
    })
  })
})
