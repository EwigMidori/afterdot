import { useState } from 'react'
import type { Language } from '../../language/courses'
import type { Entry } from '../../language/lib/resources'
import { t } from '../../language/pairs'
import type { Expression, PendingMeaning } from '../../study/collection'
import { Capture } from './Capture'

interface Props {
  language: Language
  expression: Expression
  reference?: string
  dictionary: Entry | null | undefined
  loading: boolean
  follow?: PendingMeaning
}

export function Definition({ language, expression, reference, dictionary, loading, follow }: Props) {
  const [chosen, choose] = useState('')
  const { term, meaning, lemma, reading } = expression
  const main = chosen || meaning
  const options = dictionary?.senses.filter((s) => s !== main) ?? []
  const alternate = lemma && lemma.toLowerCase() !== term.toLowerCase()
  const note = reference?.trim()
  return (
    <>
      <h2 lang={language}>{term}</h2>
      {(alternate || reading) && (
        <div lang={language} className="pronunciation">
          {alternate && lemma}
          {alternate && reading ? ' · ' : ''}
          {reading}
        </div>
      )}
      {main ? (
        <p>{main}</p>
      ) : (
        !loading && <p className="no-definition">{t('本地暂无释义', 'No offline definition.')}</p>
      )}
      {note && <p className="lookup-status">{t(`此处指代：${note}`, `Refers to: ${note}`)}</p>}
      {options.length > 0 && (
        <details className="senses">
          <summary>{t('其他释义', 'Other definitions')}</summary>
          {(chosen && meaning ? [meaning, ...options.filter((s) => s !== meaning)] : options).map((sense) => (
            <button
              type="button"
              key={sense}
              onClick={(event) => {
                choose(sense)
                const group = event.currentTarget.closest('details')
                if (group) group.open = false
              }}
            >
              {sense}
            </button>
          ))}
        </details>
      )}
      <Capture
        key={main}
        expression={{ ...expression, kind: 'word', meaning: follow && !chosen ? '' : main }}
        follow={follow}
      />
    </>
  )
}
