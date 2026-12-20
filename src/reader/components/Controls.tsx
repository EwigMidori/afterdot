import { Bookmark, ChevronLeft, ChevronRight, List, Minus, Plus, Type, Undo2 } from 'lucide-react'
import { AnimatePresence, domAnimation, LazyMotion, m, useReducedMotion } from 'motion/react'
import { type CSSProperties, useRef, useState } from 'react'
import type { ReaderLocation, ReaderSession } from '../../engine/reader'
import { t } from '../../language/pairs'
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
  }
}

function Progress({
  title,
  position,
  session,
  actions,
}: Pick<Props, 'title' | 'position' | 'session' | 'actions'>) {
  const [preview, setPreview] = useState<number | null>(null)
  const pressed = useRef(false)
  const value = preview ?? Math.round(position.progress * 1000)
  const chapter = preview === null ? position.chapter : session?.chapterAt(value / 1000)
  const percent = `${Math.round(value / 10)}%`
  const track: CSSProperties & { '--filled': string } = { '--filled': `${value / 10}%` }
  const commit = (target: number) => {
    pressed.current = false
    setPreview(null)
    actions.jump(target / 1000)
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
        value={value}
        aria-valuetext={percent}
        onPointerDown={(e) => {
          pressed.current = true
          e.currentTarget.setPointerCapture(e.pointerId)
        }}
        onChange={(e) => {
          const target = e.currentTarget.valueAsNumber
          if (pressed.current) setPreview(target)
          else session?.goTo(target / 1000)
        }}
        onPointerUp={(e) => {
          if (pressed.current) commit(e.currentTarget.valueAsNumber)
        }}
        onPointerCancel={() => {
          pressed.current = false
          setPreview(null)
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
                </div>
              </m.footer>
            </m.div>
          )}
        </AnimatePresence>
      </div>
    </LazyMotion>
  )
}
