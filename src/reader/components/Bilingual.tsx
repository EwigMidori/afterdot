import type { ReactNode } from 'react'
import type { Language } from '../../language/courses'
import { explanationLanguage, t } from '../../language/pairs'
import type { StudyPair } from '../../study/records'
import { Capture } from './Capture'
import './bilingual.css'

interface Props {
  language: Language
  source: string
  translation: string
  pairs: StudyPair[]
  bookTitle: string
}

// In English, "sea" in "seaside" is not a second occurrence of the word "sea".
function uniqueStart(text: string, fragment: string, wholeWords: boolean) {
  if (!fragment) return -1
  let start = -1
  for (let i = text.indexOf(fragment); i >= 0; i = text.indexOf(fragment, i + 1)) {
    if (wholeWords && (/\w/u.test(text.charAt(i - 1)) || /\w/u.test(text.charAt(i + fragment.length))))
      continue
    if (start >= 0) return -1
    start = i
  }
  return start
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
      const start = uniqueStart(text, fragment, field === 'target' && explanationLanguage() === 'en')
      if (start < 0) return []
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

export function Bilingual({ language, source, translation, pairs, bookTitle }: Props) {
  const original = (
    <blockquote lang={language}>
      <AlignedText text={source} field="source" pairs={pairs} />
    </blockquote>
  )
  return (
    <div className="bilingual">
      {source.length > 360 ? (
        <details>
          <summary>{t('查看原文', 'Show original')}</summary>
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
              language={language}
              expression={{
                kind: 'word',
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
