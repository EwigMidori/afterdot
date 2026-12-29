import { Check, Plus } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import type { Language } from '../../language/courses'
import { t } from '../../language/pairs'
import type { Expression, PendingMeaning } from '../../study/collection'
import { useReadingStudy } from '../../study/ReadingStudy'

interface Props {
  expression: Expression
  language?: Language
  slot?: number
  follow?: PendingMeaning
}
export function Capture({ expression, slot, follow, language }: Props) {
  const { collection } = useReadingStudy()
  const [progress, setProgress] = useState<'idle' | 'saving' | 'failed'>('idle')
  const [feedback, setFeedback] = useState<'saved' | 'removed' | null>(null)
  const pulseTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const state = collection.status(expression)
  const saved = state === 'collected'
  const title = slot === undefined ? expression.term : expression.lemma || expression.term
  const Icon = saved ? Check : Plus

  useEffect(() => () => clearTimeout(pulseTimer.current), [])

  const triggerFeedback = (kind: 'saved' | 'removed') => {
    setFeedback(kind)
    clearTimeout(pulseTimer.current)
    pulseTimer.current = setTimeout(() => setFeedback(null), 360)
  }

  const toggle = async () => {
    if (progress === 'saving') return
    setProgress('saving')
    try {
      if (saved) {
        const removed = await collection.uncollect(expression)
        setProgress('idle')
        if (removed) triggerFeedback('removed')
      } else {
        await collection.collect(expression, follow)
        setProgress('idle')
        triggerFeedback('saved')
      }
    } catch {
      setProgress('failed')
    }
  }
  const label = saved
    ? t('已收藏', 'Saved')
    : expression.kind === 'sentence'
      ? t('收藏句子', 'Save sentence')
      : state === 'another'
        ? t('追加例句', 'Add example')
        : expression.meaning || follow
          ? t('加入生词', 'Save word')
          : t('存入待补全', 'Save for later')
  const ariaLabel = saved
    ? expression.kind === 'sentence'
      ? t('已收藏，点击撤回', 'Saved, tap to remove')
      : `${t('已收藏 ', 'Saved ')}${title}${t('，点击撤回', ', tap to remove')}`
    : expression.kind === 'sentence'
      ? label
      : t('收藏 ', 'Save ') + title
  return (
    <>
      <button
        type="button"
        className={slot === undefined ? 'collect' : `expression-chip match-${slot}`}
        aria-label={ariaLabel}
        title={saved ? t('点击撤回收藏', 'Tap to remove') : label}
        data-saved={saved}
        data-just-saved={feedback === 'saved' ? 'true' : undefined}
        data-feedback={feedback ?? undefined}
        disabled={progress === 'saving'}
        onClick={() => void toggle()}
      >
        <span lang={language}>
          {slot === undefined ? label : title}
          {language === 'ja' && expression.reading && expression.reading !== title && (
            <small>{expression.reading}</small>
          )}
        </span>
        <Icon size={slot === undefined ? 18 : 15} strokeWidth={2} />
      </button>
      {progress === 'failed' && (
        <small role="alert" className="text-destructive">
          {t('保存失败，请重试', 'Couldn’t save. Try again.')}
        </small>
      )}
    </>
  )
}

export function SentenceCapture({
  sentence,
  bookTitle,
  translation,
}: Pick<Expression, 'sentence' | 'bookTitle' | 'translation'>) {
  return (
    <Capture
      expression={{
        kind: 'sentence',
        term: sentence,
        sentence,
        bookTitle,
        meaning: translation,
        translation,
      }}
    />
  )
}
