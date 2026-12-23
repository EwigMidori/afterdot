import { Download, Share2 } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { ChoiceSwitch } from '../../appearance/ChoiceSwitch'
import { Dialog } from '../../components/ui/Dialog'
import type { Language } from '../../language/courses'
import { t } from '../../language/pairs'
import {
  CARD_HEIGHT,
  CARD_WIDTH,
  type QuoteCardStyle,
  quoteCardStyles,
  renderQuoteCard,
} from './quoteCardRenderer'
import './quote-card.css'

export interface QuoteCardDialogProps {
  quote: string
  translation?: string
  bookTitle: string
  author?: string
  language?: Language
  close: () => void
}

function canvasToBlob(canvas: HTMLCanvasElement): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'))
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

export function QuoteCardDialog({
  quote,
  translation,
  bookTitle,
  author,
  language,
  close,
}: QuoteCardDialogProps) {
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [style, setStyle] = useState<QuoteCardStyle>('paper')
  const hasTranslation = Boolean(translation?.trim())
  const [showTranslation, setShowTranslation] = useState(true)
  const [status, setStatus] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d')
    if (!canvas || !ctx) return
    renderQuoteCard(
      ctx,
      { quote, translation, bookTitle, author, language, showTranslation: hasTranslation && showTranslation },
      style,
    )
  }, [quote, translation, bookTitle, author, language, hasTranslation, showTranslation, style])

  const filename = `afterdot-quote-${style}.png`

  const saveImage = async () => {
    const canvas = canvasRef.current
    if (!canvas || busy) return
    setBusy(true)
    setStatus('')
    try {
      const blob = await canvasToBlob(canvas)
      if (!blob) {
        setStatus(t('图片生成失败，请重试', 'Could not generate image.'))
        return
      }
      downloadBlob(blob, filename)
      setStatus(t('已保存图片', 'Image saved'))
    } catch {
      setStatus(t('保存失败，请重试', 'Could not save image.'))
    } finally {
      setBusy(false)
    }
  }

  const shareImage = async () => {
    const canvas = canvasRef.current
    if (!canvas || busy) return
    setBusy(true)
    setStatus('')
    try {
      const blob = await canvasToBlob(canvas)
      if (!blob) {
        setStatus(t('图片生成失败，请重试', 'Could not generate image.'))
        return
      }
      const file = new File([blob], filename, { type: 'image/png' })
      if (typeof navigator.share === 'function' && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: bookTitle })
        setStatus(t('已分享', 'Shared'))
      } else {
        downloadBlob(blob, filename)
        setStatus(t('当前环境不支持直接分享，已为你保存图片', 'Direct share unavailable; image saved'))
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return
      setStatus(t('分享失败，请重试', 'Could not share image.'))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog title={t('分享卡片', 'Share card')} close={close}>
      <div className="quote-card-dialog">
        <div className="quote-card-preview">
          <canvas
            ref={canvasRef}
            width={CARD_WIDTH}
            height={CARD_HEIGHT}
            aria-label={t('金句卡片预览', 'Quote card preview')}
          />
        </div>
        <fieldset className="quote-card-styles" aria-label={t('卡片风格', 'Card style')}>
          {quoteCardStyles.map((item) => (
            <button
              key={item.id}
              type="button"
              aria-pressed={style === item.id}
              onClick={() => setStyle(item.id)}
            >
              {item.label()}
            </button>
          ))}
        </fieldset>
        {hasTranslation && (
          <ChoiceSwitch
            label={t('显示译文', 'Show translation')}
            detail={t('在卡片上附带当前句译', 'Include the sentence translation on the card')}
            checked={showTranslation}
            toggle={setShowTranslation}
          />
        )}
        <div className="quote-card-actions">
          <button type="button" className="secondary" disabled={busy} onClick={() => void saveImage()}>
            <Download size={16} />
            {t('保存图片', 'Save image')}
          </button>
          <button type="button" className="primary" disabled={busy} onClick={() => void shareImage()}>
            <Share2 size={16} />
            {t('分享', 'Share')}
          </button>
        </div>
        {status && (
          <p className="quote-card-status" role="status">
            {status}
          </p>
        )}
      </div>
    </Dialog>
  )
}
