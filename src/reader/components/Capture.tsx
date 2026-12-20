import { Check, Plus } from 'lucide-react'
import { useState } from 'react'
import type { Expression, PendingMeaning } from '../../study/collection'
import { useReadingStudy } from '../../study/ReadingStudy'

interface Props {
  expression: Expression
  slot?: number
  follow?: PendingMeaning
}
export function Capture({ expression, slot, follow }: Props) {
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
    ? '已收藏'
    : state === 'another'
      ? '追加例句'
      : expression.meaning || follow
        ? '加入生词'
        : '存入待补全'
  return (
    <>
      <button
        type="button"
        className={slot === undefined ? 'collect' : `expression-chip match-${slot}`}
        aria-label={(saved ? '已收藏 ' : '收藏 ') + title}
        title={label}
        data-saved={saved}
        disabled={saved || progress === 'saving'}
        onClick={() => void collect()}
      >
        <span>{slot === undefined ? label : title}</span>
        <Icon size={slot === undefined ? 18 : 15} strokeWidth={2} />
      </button>
      {progress === 'failed' && (
        <small role="alert" className="text-destructive">
          保存失败，请重试
        </small>
      )}
    </>
  )
}
