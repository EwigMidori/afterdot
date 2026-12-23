import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { ReaderLocation } from '../../engine/reader'
import { readingCopy } from '../../extensions/host'
import { t } from '../../language/pairs'
import './selection.css'

type Direction = 'next' | 'prev'
interface Props {
  text: string
  extension?: Direction
  position: ReaderLocation
  select: (kind: 'word' | 'sentence') => void
  extend: (direction: Direction) => void
  canExtend: (direction: Direction) => boolean
  close: () => void
}

export function SelectionTools({ text, extension, position, select, extend, canExtend, close }: Props) {
  const long = Array.from(text.trim()).length > 320
  return (
    <div className="selection-tools" role="toolbar" aria-label={t('选文操作', 'Selection actions')}>
      <button
        type="button"
        aria-label={t('上一页续选', 'Extend to previous page')}
        title={t('上一页续选', 'Extend to previous page')}
        disabled={position.atStart || !canExtend('prev')}
        onClick={() => extend('prev')}
      >
        <ChevronLeft size={18} />
      </button>
      {extension ? (
        <span role="status">
          {extension === 'next'
            ? t('点击选文终点', 'Tap selection end')
            : t('点击选文起点', 'Tap selection start')}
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
        </>
      )}
      <button
        type="button"
        aria-label={t('下一页续选', 'Extend to next page')}
        title={t('下一页续选', 'Extend to next page')}
        disabled={position.atEnd || !canExtend('next')}
        onClick={() => extend('next')}
      >
        <ChevronRight size={18} />
      </button>
      <button type="button" onClick={close} aria-label={t('取消选文', 'Cancel selection')}>
        <X size={17} />
      </button>
    </div>
  )
}
