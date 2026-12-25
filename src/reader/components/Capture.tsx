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
  const [justSaved, setJustSaved] = useState(false)
  const pulseTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const state = collection.status(expression)
  const saved = state === 'collected'
  const title = slot === undefined ? expression.term : expression.lemma || expression.term
  const Icon = saved ? Check : Plus

  useEffect(() => () => clearTimeout(pulseTimer.current), [])

  const collect = async () => {
    if (saved || progress === 'saving') return
    setProgress('saving')
    try {
      await collection.collect(expression, follow)
      setProgress('idle')
      setJustSaved(true)
      clearTimeout(pulseTimer.current)
      pulseTimer.current = setTimeout(() => setJustSaved(false), 360)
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
  return (
    <>
      <button
        type="button"
        className={slot === undefined ? 'collect' : `expression-chip match-${slot}`}
        aria-label={
          expression.kind === 'sentence'
            ? label
            : (saved ? t('已收藏 ', 'Saved ') : t('收藏 ', 'Save ')) + title
        }
        title={label}
        data-saved={saved}
        data-just-saved={justSaved ? 'true' : undefined}
        disabled={saved || progress === 'saving'}
        onClick={() => void collect()}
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
