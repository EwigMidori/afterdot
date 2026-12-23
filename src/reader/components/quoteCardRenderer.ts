import type { Language } from '../../language/courses'
import { t } from '../../language/pairs'

export type QuoteCardStyle = 'paper' | 'pastel' | 'obsidian' | 'editorial'

export interface QuoteCardData {
  quote: string
  translation?: string
  bookTitle: string
  author?: string
  language?: Language
  showTranslation?: boolean
}

export const CARD_WIDTH = 1080
export const CARD_HEIGHT = 1350

export const quoteCardStyles: ReadonlyArray<{ id: QuoteCardStyle; label: () => string }> = [
  { id: 'paper', label: () => t('极简纸墨', 'Paper') },
  { id: 'pastel', label: () => t('柔彩可爱', 'Pastel') },
  { id: 'obsidian', label: () => t('夜间暗金', 'Obsidian') },
  { id: 'editorial', label: () => t('留白杂志', 'Editorial') },
]

const NO_LINE_START = /^[。，、；：！？）」』】》〉”’.,!?;:)\]]$/u

function isCjkChar(char: string) {
  return /[\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff]/u.test(char)
}

export function wrapMixedText(
  text: string,
  maxWidth: number,
  measure: (segment: string) => number,
): string[] {
  const lines: string[] = []
  for (const paragraph of text.replace(/\r\n/g, '\n').split('\n')) {
    const trimmed = paragraph.trim()
    if (!trimmed) {
      if (lines.length && lines.at(-1) !== '') lines.push('')
      continue
    }
    const tokens = trimmed.match(
      /[\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff]|[^\s\u2e80-\u9fff\uf900-\ufaff\u3040-\u30ff]+|\s+/gu,
    ) ?? [trimmed]
    let line = ''
    for (const token of tokens) {
      if (/^\s+$/u.test(token)) {
        if (line && measure(`${line} `) <= maxWidth) line += ' '
        continue
      }
      const candidate = line + token
      if (!line || measure(candidate) <= maxWidth) {
        line = candidate
        continue
      }
      if (NO_LINE_START.test(token) && line) {
        line += token
        continue
      }
      if (!isCjkChar(token) && measure(token) > maxWidth) {
        let partial = line
        for (const char of Array.from(token)) {
          if (partial && measure(partial + char) > maxWidth) {
            lines.push(partial.trimEnd())
            partial = char
          } else partial += char
        }
        line = partial
        continue
      }
      lines.push(line.trimEnd())
      line = token
    }
    if (line.trim()) lines.push(line.trimEnd())
  }
  return lines
}

function clampLinesToHeight(
  lines: string[],
  maxLines: number,
  maxWidth: number,
  measure: (segment: string) => number,
): string[] {
  if (maxLines <= 0) return []
  if (lines.length <= maxLines) return lines
  const kept = lines.slice(0, maxLines)
  const chars = Array.from(kept[maxLines - 1] ?? '')
  while (chars.length > 0 && measure(`${chars.join('').trimEnd()}…`) > maxWidth) {
    chars.pop()
  }
  kept[maxLines - 1] = `${chars.join('').trimEnd()}…`
  return kept
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath()
  ctx.moveTo(x + r, y)
  ctx.arcTo(x + w, y, x + w, y + h, r)
  ctx.arcTo(x + w, y + h, x, y + h, r)
  ctx.arcTo(x, y + h, x, y, r)
  ctx.arcTo(x, y, x + w, y, r)
  ctx.closePath()
}

function paletteFor(style: QuoteCardStyle) {
  switch (style) {
    case 'pastel':
      return {
        ink: '#3f3536',
        muted: '#7f6e70',
        accent: '#d98a7c',
        rule: '#edd4cf',
        bg: ['#fff4ef', '#f4f8f1', '#fbeff2'] as const,
        card: 'rgba(255, 255, 255, 0.78)',
      }
    case 'obsidian':
      return {
        ink: '#f1ece0',
        muted: '#b9aa8c',
        accent: '#c9a66b',
        rule: '#493f2e',
        bg: ['#121210', '#1a1814', '#0f0e0c'] as const,
        card: 'rgba(255, 245, 224, 0.03)',
      }
    case 'editorial':
      return {
        ink: '#1d1d1b',
        muted: '#6c6a64',
        accent: '#1d1d1b',
        rule: '#e2e0da',
        bg: ['#ffffff', '#ffffff', '#fafaf8'] as const,
        card: '',
      }
    default:
      return {
        ink: '#28221b',
        muted: '#5b4f42',
        accent: '#a94134',
        rule: '#d8cbb7',
        bg: ['#faf5ea', '#f3ead9', '#efe3cd'] as const,
        card: '',
      }
  }
}

export function renderQuoteCard(ctx: CanvasRenderingContext2D, data: QuoteCardData, style: QuoteCardStyle) {
  const w = CARD_WIDTH
  const h = CARD_HEIGHT
  const p = paletteFor(style)
  const serif = '"Source Serif 4", Georgia, "Noto Serif CJK SC", "Songti SC", "Yu Mincho", serif'
  const sans = 'Inter, "PingFang SC", "Hiragino Sans", "Microsoft YaHei", system-ui, sans-serif'

  const grad = ctx.createLinearGradient(0, 0, w, h)
  grad.addColorStop(0, p.bg[0])
  grad.addColorStop(0.55, p.bg[1])
  grad.addColorStop(1, p.bg[2])
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, w, h)

  if (style === 'pastel') {
    ctx.save()
    ctx.globalAlpha = 0.42
    ctx.fillStyle = '#ffd9d0'
    ctx.beginPath()
    ctx.arc(130, 150, 110, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#d7ead8'
    ctx.beginPath()
    ctx.arc(960, 1180, 140, 0, Math.PI * 2)
    ctx.fill()
    ctx.fillStyle = '#f6d8e6'
    ctx.beginPath()
    ctx.arc(940, 210, 62, 0, Math.PI * 2)
    ctx.fill()
    ctx.restore()

    roundRect(ctx, 76, 92, w - 152, h - 184, 42)
    ctx.fillStyle = p.card
    ctx.fill()
    ctx.strokeStyle = p.rule
    ctx.lineWidth = 2.5
    ctx.stroke()
  } else if (style === 'obsidian') {
    ctx.strokeStyle = p.accent
    ctx.lineWidth = 2
    ctx.globalAlpha = 0.48
    ctx.strokeRect(64, 64, w - 128, h - 128)
    ctx.globalAlpha = 0.22
    ctx.strokeRect(80, 80, w - 160, h - 160)
    ctx.globalAlpha = 1
  } else if (style === 'paper') {
    ctx.strokeStyle = p.rule
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(108, 128)
    ctx.lineTo(w - 108, 128)
    ctx.moveTo(108, h - 178)
    ctx.lineTo(w - 108, h - 178)
    ctx.stroke()
  } else if (style === 'editorial') {
    ctx.fillStyle = p.accent
    ctx.fillRect(104, 140, 6, h - 290)
    ctx.strokeStyle = p.rule
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(148, h - 178)
    ctx.lineTo(w - 108, h - 178)
    ctx.stroke()
  }

  const left = style === 'editorial' ? 148 : 132
  const maxWidth = w - left - (style === 'editorial' ? 108 : 132)
  const quote = data.quote.trim()
  const chars = Array.from(quote).length
  const quoteSize = chars <= 48 ? 58 : chars <= 120 ? 48 : chars <= 220 ? 40 : 34
  const quoteLineHeight = Math.round(quoteSize * 1.62)
  const transText = data.showTranslation && data.translation?.trim() ? data.translation.trim() : ''
  const transSize = 30
  const transLineHeight = 48

  const bodyTop = style === 'editorial' ? 260 : 290
  const bodyBottom = h - 220
  const maxBodyHeight = bodyBottom - bodyTop
  ctx.font = `400 ${quoteSize}px ${serif}`
  const measureQuote = (segment: string) => ctx.measureText(segment).width
  const rawQuoteLines = wrapMixedText(quote, maxWidth, measureQuote)
  ctx.font = `400 ${transSize}px ${sans}`
  const measureTrans = (segment: string) => ctx.measureText(segment).width
  const rawTransLines = transText ? wrapMixedText(transText, maxWidth, measureTrans) : []

  // Reserve room for at least two lines of translation when present so long quotes never collide with the footer.
  const minTransReserve = rawTransLines.length ? 48 + Math.min(2, rawTransLines.length) * transLineHeight : 0
  const maxQuoteLines = Math.max(1, Math.floor((maxBodyHeight - minTransReserve) / quoteLineHeight))
  ctx.font = `400 ${quoteSize}px ${serif}`
  const quoteLines = clampLinesToHeight(rawQuoteLines, maxQuoteLines, maxWidth, measureQuote)
  const usedQuoteHeight = quoteLines.length * quoteLineHeight
  const remainingForTrans = maxBodyHeight - usedQuoteHeight - 48
  const maxTransLines = rawTransLines.length
    ? Math.max(0, Math.floor(remainingForTrans / transLineHeight))
    : 0
  ctx.font = `400 ${transSize}px ${sans}`
  const transLines = clampLinesToHeight(rawTransLines, maxTransLines, maxWidth, measureTrans)

  if (style === 'editorial') {
    ctx.fillStyle = p.muted
    ctx.font = `600 22px ${sans}`
    const header = [data.bookTitle, data.author].filter(Boolean).join('  ·  ').toUpperCase()
    ctx.fillText(header.slice(0, 56), left, 180)
  } else {
    ctx.fillStyle = p.accent
    ctx.font = `400 112px ${serif}`
    ctx.fillText('“', left - 6, style === 'pastel' ? 250 : 262)
  }

  const quoteHeight = quoteLines.length * quoteLineHeight
  const transHeight = transLines.length ? 48 + transLines.length * transLineHeight : 0
  const totalHeight = quoteHeight + transHeight
  let y = Math.max(bodyTop, bodyTop + (maxBodyHeight - totalHeight) / 2)

  ctx.fillStyle = p.ink
  ctx.font = `400 ${quoteSize}px ${serif}`
  ctx.textBaseline = 'top'
  for (const line of quoteLines) {
    if (line) ctx.fillText(line, left, y)
    y += quoteLineHeight
  }

  if (transLines.length) {
    y += 22
    ctx.strokeStyle = p.rule
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.moveTo(left, y)
    ctx.lineTo(left + 72, y)
    ctx.stroke()
    y += 26
    ctx.fillStyle = p.muted
    ctx.font = `400 ${transSize}px ${sans}`
    for (const line of transLines) {
      if (line) ctx.fillText(line, left, y)
      y += transLineHeight
    }
  }

  // Footer source and subtle brand signature
  const footerY = h - 146
  ctx.textBaseline = 'alphabetic'
  ctx.fillStyle = p.ink
  ctx.font = `600 26px ${serif}`
  ctx.fillText(`《${data.bookTitle}》`, left, footerY)
  if (data.author) {
    ctx.fillStyle = p.muted
    ctx.font = `400 22px ${sans}`
    ctx.fillText(data.author, left, footerY + 36)
  }
  ctx.fillStyle = p.muted
  ctx.textAlign = 'right'
  ctx.font = `500 20px ${sans}`
  ctx.fillText('Afterdot · 句末', w - (style === 'editorial' ? 108 : 132), footerY + 18)
  ctx.textAlign = 'left'
}
