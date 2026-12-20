import { useState } from 'react'
import type { Entry } from '../../language/lib/resources'
import type { Expression, PendingMeaning } from '../../study/collection'
import { Capture } from './Capture'

interface Props {
  expression: Expression
  dictionary: Entry | null | undefined
  loading: boolean
  follow?: PendingMeaning
}

export function Definition({ expression, dictionary, loading, follow }: Props) {
  const [chosen, choose] = useState('')
  const { term, meaning, lemma, reading } = expression
  const main = chosen || meaning
  const options = dictionary?.senses.filter((s) => s !== main) ?? []
  const alternate = lemma && lemma.toLowerCase() !== term.toLowerCase()
  return (
    <>
      <h2>{term}</h2>
      {(alternate || reading) && (
        <div className="pronunciation">
          {alternate && lemma}
          {alternate && reading ? ' · ' : ''}
          {reading}
        </div>
      )}
      {main ? <p>{main}</p> : !loading && <p className="no-definition">本地暂无释义</p>}
      {options.length > 0 && (
        <details className="senses">
          <summary>其他释义</summary>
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
        expression={{ ...expression, meaning: follow && !chosen ? '' : main }}
        follow={follow}
      />
    </>
  )
}
