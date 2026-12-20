import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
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
  const state = collection.status(expression)
  const saved = state === 'collected'
  const title = slot === undefined ? expression.term : expression.lemma || expression.term
  const Icon = saved ? Check : Plus
  const collect = async () => {
    if (saved || progress === 'saving') return
    setProgress('saving')
    try {
      await collection.collect(expression, follow)
      setProgress('idle')
    } catch {
      setProgress('failed')
    }
  }
  const label = saved
    ? t('已收藏', 'Saved')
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
        aria-label={(saved ? t('已收藏 ', 'Saved ') : t('收藏 ', 'Save ')) + title}
        title={label}
        data-saved={saved}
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
