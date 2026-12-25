import { Bookmark, Check, Copy, X } from 'lucide-react'
import { type ReactNode, useEffect, useRef, useState } from 'react'
import { readingCopy } from '../../extensions/host'
import { t } from '../../language/pairs'
import { useReadingStudy } from '../../study/ReadingStudy'
import './selection.css'

type Direction = 'next' | 'prev'

interface Props {
  text: string
  sentence?: string
  bookTitle: string
  extension?: Direction
  select: (kind: 'word' | 'sentence') => void
  close: () => void
  // Reserved slot for Phase 2C share-card action.
  extraAction?: ReactNode
}

export function SelectionTools({ text, sentence, bookTitle, extension, select, close, extraAction }: Props) {
  const { collection } = useReadingStudy()
  const [saving, setSaving] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const [copied, setCopied] = useState(false)
  const copyTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const long = Array.from(text.trim()).length > 320
  const trimmed = text.trim()
  const expression = {
    kind: 'sentence' as const,
    term: trimmed,
    sentence: sentence || trimmed,
    bookTitle,
    meaning: '',
    translation: '',
  }
  const saved = Boolean(trimmed) && collection.status(expression) === 'collected'

  useEffect(
    () => () => {
      clearTimeout(copyTimer.current)
      clearTimeout(saveTimer.current)
    },
    [],
  )

  const collect = async () => {
    if (!trimmed || saved || saving) return
    setSaving(true)
    try {
      await collection.collect(expression)
      setJustSaved(true)
      clearTimeout(saveTimer.current)
      saveTimer.current = setTimeout(() => setJustSaved(false), 360)
    } catch {
      // Keep the button actionable when storage rejects the save.
    } finally {
      setSaving(false)
    }
  }

  const copy = async () => {
    if (!trimmed) return
    const writeText = navigator.clipboard?.writeText
    if (typeof writeText !== 'function') {
      setCopied(false)
      return
    }
    try {
      await writeText.call(navigator.clipboard, text)
      setCopied(true)
      clearTimeout(copyTimer.current)
      copyTimer.current = setTimeout(() => setCopied(false), 1500)
    } catch {
      setCopied(false)
    }
  }

  return (
    <div className="selection-tools" role="toolbar" aria-label={t('选文操作', 'Selection actions')}>
      {extension ? (
        <span role="status">
          {extension === 'next'
            ? t('正在向后续选，点击终点', 'Extending forward, tap end')
            : t('正在向前续选，点击起点', 'Extending back, tap start')}
        </span>
      ) : (
        <>
          {!long && (
            <button type="button" onClick={() => select('word')}>
              {t('查词', 'Look up')}
            </button>
          )}
          <button type="button" onClick={() => select('sentence')}>
            {readingCopy.selectionSentenceLabel()}
          </button>
          <button
            type="button"
            disabled={!trimmed || saved || saving}
            aria-label={saved ? t('已收藏', 'Saved') : t('收藏', 'Save')}
            data-saved={saved ? 'true' : undefined}
            data-just-saved={justSaved ? 'true' : undefined}
            onClick={() => void collect()}
          >
            {saved ? <Check size={15} /> : <Bookmark size={15} />}
            <span>{saved ? t('已收藏', 'Saved') : t('收藏', 'Save')}</span>
          </button>
          <button
            type="button"
            disabled={!trimmed}
            aria-label={copied ? t('已复制', 'Copied') : t('复制', 'Copy')}
            onClick={() => void copy()}
          >
            {copied ? <Check size={15} /> : <Copy size={15} />}
            <span>{copied ? t('已复制', 'Copied') : t('复制', 'Copy')}</span>
          </button>
          {extraAction}
        </>
      )}
      <button type="button" onClick={close} aria-label={t('取消选文', 'Cancel selection')}>
        <X size={17} />
      </button>
    </div>
  )
}
