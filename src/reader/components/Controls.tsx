import { Bookmark, ChevronLeft, ChevronRight, List, Minus, Play, Plus, Type, Undo2 } from 'lucide-react'
import { AnimatePresence, domAnimation, LazyMotion, m, useReducedMotion } from 'motion/react'
import { type CSSProperties, useRef, useState } from 'react'
import type { ReaderLocation, ReaderSession } from '../../engine/reader'
import { t } from '../../language/pairs'
import { formatProgressPercent, stepScrubValue } from '../lib/progressScrub'
import './controls.css'

export type ReaderPanel = 'toc' | 'settings'
interface Props {
  title: string
  position: ReaderLocation
  marked: boolean
  visible: boolean
  session?: ReaderSession
  fontSize: number
  actions: {
    panel: (panel: ReaderPanel) => void
    leave: () => void
    dismiss: () => void
    toggleMark: () => void
    turn: (direction: 'prev' | 'next') => void
    jump: (target: number) => void
    resize: (size: number) => void
    autoRead?: () => void
  }
}

function Progress({
  title,
  position,
  session,
  actions,
}: Pick<Props, 'title' | 'position' | 'session' | 'actions'>) {
  const [preview, setPreview] = useState<number | null>(null)
  const [fineMode, setFineMode] = useState(false)
  const dragRef = useRef<{
    id: number
    startY: number
    lastX: number
    lastTime: number
    width: number
    value: number
  } | null>(null)
  const value = preview ?? Math.round(position.progress * 1000)
  const dragging = preview !== null
  const chapter = !dragging ? position.chapter : session?.chapterAt(value / 1000)
  const percent = formatProgressPercent(value, dragging)
  const track: CSSProperties & { '--filled': string } = { '--filled': `${value / 10}%` }
  const commit = (target: number) => {
    dragRef.current = null
    setPreview(null)
    setFineMode(false)
    actions.jump(Math.round(target) / 1000)
  }
  const cancel = () => {
    dragRef.current = null
    setPreview(null)
    setFineMode(false)
  }
  return (
    <>
      <div className="tools-position">
        <button
          type="button"
          className="icon"
          aria-label={t('上一页', 'Previous page')}
          disabled={position.atStart}
          onClick={() => actions.turn('prev')}
        >
          <ChevronLeft />
        </button>
        <div>
          <span>{chapter && chapter !== '正文' ? chapter : title}</span>
          <small>{percent}</small>
          {dragging && fineMode && <em className="tools-fine-badge">{t('精细', 'Fine')}</em>}
        </div>
        <button
          type="button"
          className="icon"
          aria-label={t('下一页', 'Next page')}
          disabled={position.atEnd}
          onClick={() => actions.turn('next')}
        >
          <ChevronRight />
        </button>
      </div>
      <input
        className="tools-progress"
        style={track}
        aria-label={t('阅读进度', 'Reading progress')}
        type="range"
        min={0}
        max={1000}
        value={Math.round(value)}
        aria-valuetext={percent}
        onPointerDown={(e) => {
          if (e.button !== 0 || !e.isPrimary) return
          const rect = e.currentTarget.getBoundingClientRect()
          const width = Math.max(1, rect.width)
          const ratio = Math.max(0, Math.min(1, (e.clientX - rect.left) / width))
          const startValue = ratio * 1000
          dragRef.current = {
            id: e.pointerId,
            startY: e.clientY,
            lastX: e.clientX,
            lastTime: e.timeStamp,
            width,
            value: startValue,
          }
          setPreview(startValue)
          setFineMode(false)
          e.currentTarget.setPointerCapture?.(e.pointerId)
        }}
        onPointerMove={(e) => {
          const drag = dragRef.current
          if (!drag || drag.id !== e.pointerId) return
          const dx = e.clientX - drag.lastX
          const dt = Math.max(1, e.timeStamp - drag.lastTime)
          const speedPxPerSec = (Math.abs(dx) / dt) * 1000
          const verticalOffsetPx = Math.abs(e.clientY - drag.startY)
          const step = stepScrubValue({
            current: drag.value,
            deltaX: dx,
            trackWidth: drag.width,
            speedPxPerSec,
            verticalOffsetPx,
          })
          drag.lastX = e.clientX
          drag.lastTime = e.timeStamp
          drag.value = step.value
          setPreview(step.value)
          setFineMode(step.fine)
        }}
        onChange={(e) => {
          if (!dragRef.current) {
            session?.goTo(e.currentTarget.valueAsNumber / 1000)
          }
        }}
        onPointerUp={(e) => {
          const drag = dragRef.current
          if (drag && drag.id === e.pointerId) commit(drag.value)
        }}
        onPointerCancel={(e) => {
          if (dragRef.current?.id === e.pointerId) cancel()
        }}
        onLostPointerCapture={() => {
          if (dragRef.current) cancel()
        }}
      />
    </>
  )
}

export function Controls({ title, position, marked, visible, actions, session, fontSize }: Props) {
  const quiet = useReducedMotion()
  const motion = (distance: number) => ({
    initial: { y: quiet ? 0 : distance, opacity: 0 },
    animate: { y: 0, opacity: 1 },
    transition: quiet
      ? { duration: 0 }
      : ({ type: 'spring', stiffness: 480, damping: 38, mass: 0.74 } as const),
    exit: { y: quiet ? 0 : distance, opacity: 0, transition: { duration: quiet ? 0 : 0.14 } },
  })
  return (
    <LazyMotion features={domAnimation}>
      <div className="reading-tools" inert={!visible}>
        <AnimatePresence>
          {visible && (
            <m.div
              key="controls"
              className="tools-layer"
              exit={{ opacity: 0 }}
              transition={{ duration: quiet ? 0 : 0.14 }}
            >
              <button
                type="button"
                aria-label={t('继续阅读', 'Continue reading')}
                className="dismiss-tools"
                onClick={actions.dismiss}
              />
              <m.header {...motion(-12)}>
                <button
                  type="button"
                  aria-label={t('返回书架', 'Back to library')}
                  title={t('返回书架', 'Back to library')}
                  className="icon"
                  onClick={actions.leave}
                >
                  <ChevronLeft />
                </button>
                {session?.canReturn && (
                  <button
                    type="button"
                    className="link-return"
                    onClick={() => {
                      session.returnFromLink()
                      actions.dismiss()
                    }}
                  >
                    <Undo2 size={17} /> {t('返回原处', 'Go back')}
                  </button>
                )}
                <button
                  type="button"
                  className="icon bookmark"
                  aria-pressed={marked}
                  aria-label={marked ? t('移除书签', 'Remove bookmark') : t('添加书签', 'Add bookmark')}
                  title={marked ? t('移除书签', 'Remove bookmark') : t('添加书签', 'Add bookmark')}
                  disabled={!position.cfi}
                  onClick={actions.toggleMark}
                >
                  <Bookmark fill={marked ? 'currentColor' : 'none'} />
                </button>
              </m.header>
              <m.footer {...motion(20)}>
                <Progress position={position} session={session} actions={actions} title={title} />
                <div className="tools-actions">
                  <button
                    type="button"
                    aria-label={t('目录与书签', 'Contents and bookmarks')}
                    onClick={() => actions.panel('toc')}
                  >
                    <List />
                    {t('目录', 'Contents')}
                  </button>
                  <div className="quick-size">
                    <button
                      type="button"
                      aria-label={t('减小字号', 'Decrease font size')}
                      disabled={fontSize <= 14}
                      onClick={() => actions.resize(fontSize - 1)}
                    >
                      <Minus />
                    </button>
                    <output aria-label={t('当前字号', 'Current font size')}>{fontSize}</output>
                    <button
                      type="button"
                      aria-label={t('增大字号', 'Increase font size')}
                      disabled={fontSize >= 32}
                      onClick={() => actions.resize(fontSize + 1)}
                    >
                      <Plus />
                    </button>
                  </div>
                  <button
                    type="button"
                    aria-label={t('阅读设置', 'Reading settings')}
                    onClick={() => actions.panel('settings')}
                  >
                    <Type />
                    {t('排版', 'Layout')}
                  </button>
                  {actions.autoRead && (
                    <button
                      type="button"
                      className="auto-read-entry"
                      aria-label={t('自动阅读', 'Auto-read')}
                      title={t('自动阅读', 'Auto-read')}
                      onClick={actions.autoRead}
                    >
                      <Play />
                    </button>
                  )}
                </div>
              </m.footer>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </LazyMotion>
  )
}
