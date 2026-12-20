import type { ReactNode } from 'react'
import type { StudyPair } from '../../study/records'
import { Capture } from './Capture'
import './bilingual.css'

interface Props {
  source: string
  translation: string
  pairs: StudyPair[]
  bookTitle: string
}

function AlignedText({
  text,
  pairs,
  field,
}: {
  text: string
  pairs: StudyPair[]
  field: 'source' | 'target'
}) {
  const ranges = pairs
    .flatMap((pair, slot) => {
      const fragment = pair[field]
      const start = text.indexOf(fragment)
      if (!fragment || start < 0 || start !== text.lastIndexOf(fragment)) return []
      return [{ start, slot, fragment }]
    })
    .sort((a, b) => a.start - b.start || b.fragment.length - a.fragment.length)
  const spans: ReactNode[] = []
  let cursor = 0
  for (const { start, slot, fragment } of ranges) {
    if (start < cursor) continue
    spans.push(
      text.slice(cursor, start),
      <mark key={start} className={`match-${slot}`}>
        {fragment}
      </mark>,
    )
    cursor = start + fragment.length
  }
  return (
    <>
      {spans}
      {text.slice(cursor)}
    </>
  )
}

export function Bilingual({ source, translation, pairs, bookTitle }: Props) {
  const original = (
    <blockquote>
      <AlignedText text={source} field="source" pairs={pairs} />
    </blockquote>
  )
  return (
    <div className="bilingual">
      {source.length > 360 ? (
        <details>
          <summary>查看原文</summary>
          {original}
        </details>
      ) : (
        original
      )}
      {translation && (
        <p>
          <AlignedText text={translation} field="target" pairs={pairs} />
        </p>
      )}
      {pairs.length > 0 && (
        <div className="expressions">
          {pairs.map((pair, slot) => (
            <Capture
              key={pair.source + pair.target}
              slot={slot}
              expression={{
                term: pair.source,
                meaning: pair.gloss,
                lemma: pair.lemma,
                reading: pair.reading,
                bookTitle,
                translation,
                sentence: source,
              }}
            />
          ))}
        </div>
      )}
    </div>
  )
}
