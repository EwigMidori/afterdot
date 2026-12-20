import { ChevronLeft, ChevronRight, X } from 'lucide-react'
import type { ReaderLocation } from '../../engine/reader'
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
  const long = text.length > 320
  return (
    <div className="selection-tools" role="toolbar" aria-label="选文操作">
      <button
        type="button"
        aria-label="上一页续选"
        title="上一页续选"
        disabled={position.atStart || !canExtend('prev')}
        onClick={() => extend('prev')}
      >
        <ChevronLeft size={18} />
      </button>
      {extension ? (
        <span role="status">{extension === 'next' ? '点击选文终点' : '点击选文起点'}</span>
      ) : (
        <>
          {!long && (
            <button type="button" onClick={() => select('word')}>
              查词
            </button>
          )}
          <button type="button" onClick={() => select('sentence')}>
            摘录
          </button>
        </>
      )}
      <button
        type="button"
        aria-label="下一页续选"
        title="下一页续选"
        disabled={position.atEnd || !canExtend('next')}
        onClick={() => extend('next')}
      >
        <ChevronRight size={18} />
      </button>
      <button type="button" onClick={close} aria-label="取消选文">
        <X size={17} />
      </button>
    </div>
  )
}
