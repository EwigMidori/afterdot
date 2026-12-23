// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { domAnimation, LazyMotion } from 'motion/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { settings } from '../../library/data'
import { ReadingStudyProvider } from '../../study/ReadingStudy'
import { Annotation } from '../Annotation'
import { QuoteCardDialog } from './QuoteCardDialog'
import { renderQuoteCard, wrapMixedText } from './quoteCardRenderer'

function makeMockCtx() {
  return {
    createLinearGradient: () => ({ addColorStop: vi.fn() }),
    fillRect: vi.fn(),
    strokeRect: vi.fn(),
    beginPath: vi.fn(),
    moveTo: vi.fn(),
    lineTo: vi.fn(),
    arc: vi.fn(),
    arcTo: vi.fn(),
    closePath: vi.fn(),
    fill: vi.fn(),
    stroke: vi.fn(),
    save: vi.fn(),
    restore: vi.fn(),
    fillText: vi.fn(),
    measureText: (text: string) => ({ width: text.length * 16 }),
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textBaseline: 'alphabetic',
    textAlign: 'left',
  } as unknown as CanvasRenderingContext2D
}

let ctx: CanvasRenderingContext2D

beforeEach(() => {
  ctx = makeMockCtx()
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
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: () => ctx,
  })
  Object.defineProperty(HTMLCanvasElement.prototype, 'toBlob', {
    configurable: true,
    value: (cb: BlobCallback) => cb(new Blob(['png-bytes'], { type: 'image/png' })),
  })
  vi.stubGlobal('URL', {
    createObjectURL: vi.fn(() => 'blob:quote-card'),
    revokeObjectURL: vi.fn(),
  })
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('wrapMixedText', () => {
  it('wraps mixed CJK/English lines and avoids starting lines with closing punctuation', () => {
    const lines = wrapMixedText('Hello world 你好世界。', 110, (s) => s.length * 16)
    expect(lines.length).toBeGreaterThanOrEqual(2)
    expect(lines.every((line) => !line.startsWith('。'))).toBe(true)
  })

  it('clamps ultra-long quotes and translations with ellipsis before the footer area', () => {
    const fillText = vi.fn()
    const mockCtx = { ...makeMockCtx(), fillText } as unknown as CanvasRenderingContext2D
    renderQuoteCard(
      mockCtx,
      {
        quote: 'Very long quote sentence '.repeat(120),
        translation: '这是一段很长很长的译文用来验证不会溢出到页脚。'.repeat(40),
        bookTitle: 'Long Book',
        author: 'Author',
        showTranslation: true,
      },
      'paper',
    )
    const calls = fillText.mock.calls as Array<[string, number, number]>
    const bodyCalls = calls.filter(
      ([text]) => text !== '“' && !text.startsWith('《') && text !== 'Author' && text !== 'Afterdot · 句末',
    )
    expect(bodyCalls.some(([text]) => text.endsWith('…'))).toBe(true)
    expect(bodyCalls.every(([, , y]) => y < 1350 - 200)).toBe(true)
  })
})

describe('QuoteCardDialog', () => {
  it('switches among 4 styles, toggles translation only when present, and saves PNG', async () => {
    const { rerender } = render(
      <QuoteCardDialog quote="Stay curious." bookTitle="Alice" author="Lewis Carroll" close={vi.fn()} />,
    )
    expect(screen.queryByRole('switch', { name: '显示译文' })).toBeNull()
    for (const label of ['极简纸墨', '柔彩可爱', '夜间暗金', '留白杂志']) {
      expect(screen.getByRole('button', { name: label })).toBeTruthy()
    }

    rerender(
      <QuoteCardDialog
        quote="Stay curious."
        translation="保持好奇。"
        bookTitle="Alice"
        author="Lewis Carroll"
        close={vi.fn()}
      />,
    )
    const user = userEvent.setup()
    const toggle = screen.getByRole('switch', { name: '显示译文' })
    expect(toggle.getAttribute('aria-checked')).toBe('true')
    await user.click(toggle)
    expect(toggle.getAttribute('aria-checked')).toBe('false')

    await user.click(screen.getByRole('button', { name: '柔彩可爱' }))
    expect(screen.getByRole('button', { name: '柔彩可爱' }).getAttribute('aria-pressed')).toBe('true')

    await user.click(screen.getByRole('button', { name: '保存图片' }))
    await screen.findByText('已保存图片')
  })

  it('uses navigator.share when supported and falls back to saving when unsupported', async () => {
    render(<QuoteCardDialog quote="Quiet sea." bookTitle="Sea" close={vi.fn()} />)
    const user = userEvent.setup()
    const share = vi.fn(async () => {})
    Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => true })
    Object.defineProperty(navigator, 'share', { configurable: true, value: share })
    await user.click(screen.getByRole('button', { name: '分享' }))
    await waitFor(() => expect(share).toHaveBeenCalledTimes(1))
    await screen.findByText('已分享')

    Object.defineProperty(navigator, 'canShare', { configurable: true, value: undefined })
    Object.defineProperty(navigator, 'share', { configurable: true, value: undefined })
    await user.click(screen.getByRole('button', { name: '分享' }))
    await screen.findByText('当前环境不支持直接分享，已为你保存图片')
  })
})

describe('Annotation share-card entry', () => {
  it('calls onShareQuote with the current sentence from the sentence lookup card', async () => {
    vi.stubGlobal('matchMedia', () => ({
      matches: false,
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    }))
    const onShareQuote = vi.fn()
    const client = new QueryClient()
    render(
      <QueryClientProvider client={client}>
        <ReadingStudyProvider words={[]} familiar={[]} save={async () => {}} report={vi.fn()}>
          <LazyMotion features={domAnimation}>
            <Annotation
              lookup={{ kind: 'sentence', text: 'A bright cold day.', sentence: 'A bright cold day.' }}
              dock="bottom"
              bookTitle="Sample Book"
              prefs={settings.parse({ profile: 'en' })}
              close={vi.fn()}
              onShareQuote={onShareQuote}
            />
          </LazyMotion>
        </ReadingStudyProvider>
      </QueryClientProvider>,
    )
    const user = userEvent.setup()
    await user.click(await screen.findByRole('button', { name: '制作分享卡片' }))
    expect(onShareQuote).toHaveBeenCalledWith({ quote: 'A bright cold day.', translation: undefined })
  })
})
