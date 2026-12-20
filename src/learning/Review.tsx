import { AnimatePresence, domAnimation, LazyMotion, m, useIsPresent, useReducedMotion } from 'motion/react'
import { t } from '../language/pairs'
import { Pronunciation } from './components/Pronunciation'
import { useReviewIntent } from './hooks/useReviewIntent'
import './review.css'
import { Check, CheckCheck, NotebookText } from 'lucide-react'
import { useEffect, useState } from 'react'
import type { WordWriter } from './actions'
import { Context } from './Context'
import { useLearningSave } from './hooks/useLearningSave'
import { examplesOf } from './lib/collection'
import { describeDelay, preview, rate, reviewQueue, reviewTime, toggleKnown, type Word } from './word'

export interface Revealed {
  id: string
  created: number
  due: number
}
interface Props {
  words: Word[]
  onSave: WordWriter
  automatic?: boolean
  face: { revealed?: Revealed; show: (value: Revealed) => void }
  openVocabulary?: () => void
}

export function Review({ words, onSave, automatic, face, openVocabulary }: Props) {
  const accept = useReviewIntent()
  const reduced = useReducedMotion()
  const [, refresh] = useState(0)
  const now = Date.now()
  const { current, remaining, nextDue } = reviewQueue(words, now, face.revealed?.id)
  useEffect(() => {
    if (!Number.isFinite(nextDue)) return
    const delay = Math.min(Math.max(nextDue - now, 1), 60_000)
    const timer = window.setTimeout(() => refresh((value) => value + 1), delay)
    return () => window.clearTimeout(timer)
  }, [nextDue, now])

  return (
    <>
      <header className="learn-heading">
        <div className="learn-title">
          <h1>{t('复习', 'Review')}</h1>
          {remaining > 0 && (
            <span aria-live="polite">
              {t('剩余', 'Remaining')} {remaining}
            </span>
          )}
        </div>
        {openVocabulary && (
          <button type="button" className="secondary" onClick={openVocabulary}>
            <NotebookText size={17} />
            {t('词库', 'Vocabulary')}
          </button>
        )}
      </header>
      <LazyMotion features={domAnimation}>
        <div className="learn-stage">
          <AnimatePresence initial={false}>
            {current ? (
              <Recall
                accept={accept}
                face={face}
                key={current.id}
                reduced={reduced !== false}
                word={current}
                onSave={onSave}
                automatic={automatic}
                now={now}
              />
            ) : (
              <div className="learn-empty" role="status" key="empty">
                <CheckCheck size={32} strokeWidth={1.5} />
                <strong>
                  {Number.isFinite(nextDue)
                    ? t('本轮复习完成', 'Review complete')
                    : t('暂无待复习的词条', 'No words due for review')}
                </strong>
                {Number.isFinite(nextDue) && (
                  <span>
                    {t(
                      `下次复习在 ${describeDelay(nextDue - now)}后`,
                      `Next review in ${describeDelay(nextDue - now)}`,
                    )}
                  </span>
                )}
              </div>
            )}
          </AnimatePresence>
        </div>
      </LazyMotion>
    </>
  )
}

function Recall({
  word,
  face,
  onSave,
  automatic,
  now,
  accept,
  reduced,
}: Pick<Props, 'onSave' | 'automatic' | 'face'> & {
  word: Word
  now: number
  accept: ReturnType<typeof useReviewIntent>
  reduced: boolean
}) {
  const present = useIsPresent()
  const due = reviewTime(word)
  const revealed =
    face.revealed?.id === word.id && face.revealed.created === word.created && face.revealed.due === due
  const commit = useLearningSave()
  const examples = examplesOf(word)
  const example = examples[(word.memory?.repetitions ?? 0) % examples.length]
  return (
    <m.article
      className="learn-recall"
      inert={!present}
      aria-hidden={!present}
      initial={reduced ? false : { opacity: 0, x: 16 }}
      animate={{ opacity: 1, x: 0 }}
      exit={reduced ? {} : { opacity: 0, x: -16 }}
      transition={reduced ? { duration: 0 } : { duration: 0.2, ease: [0.19, 0.83, 0.25, 1] }}
    >
      <div className="learn-source">{example.bookTitle}</div>
      <Context word={example} />
      {revealed ? (
        <>
          <div className="learn-answer">
            <strong>{word.meaning}</strong>
            <Pronunciation example={example} />
            {example.translation && <p>{example.translation}</p>}
          </div>
          <div className="learn-grades">
            {preview(word, now, automatic).map(({ grade, label, delay, mastered }) => (
              <button
                type="button"
                key={grade}
                disabled={commit.busy}
                onClick={(event) => {
                  if (accept(word.id, event))
                    void commit.save(() => onSave(rate(word, grade, Date.now(), automatic)))
                }}
              >
                {label}
                <small>{mastered ? t('转为熟词', 'Mark known') : describeDelay(delay)}</small>
              </button>
            ))}
          </div>
        </>
      ) : (
        <button
          type="button"
          className="learn-primary"
          onClick={(event) => {
            if (accept(word.id, event)) face.show({ id: word.id, created: word.created, due })
          }}
        >
          {t('显示释义', 'Show definition')}
        </button>
      )}
      {commit.error && (
        <p className="text-destructive mt-4 text-sm" role="alert">
          {t('保存失败，请检查设备空间后重试。', 'Could not save. Check your storage and try again.')}
        </p>
      )}
      <button
        type="button"
        className="learn-quiet"
        disabled={commit.busy}
        onClick={(event) => {
          if (accept(word.id, event)) void commit.save(() => onSave(toggleKnown(word)))
        }}
      >
        <Check size={16} />
        {t('标为熟词', 'Mark as known')}
      </button>
    </m.article>
  )
}
