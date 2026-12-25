import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useMemo, useState } from 'react'
import type { Language } from '../../language/courses'
import { dictionaryQuery, type Entry } from '../../language/lib/resources'
import { findPhraseAt, type PhraseMatch } from '../../language/lib/tokenize'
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

interface PhraseState {
  term: string
  sentence: string
  match: PhraseMatch
}

interface PhraseProps {
  language: Language
  expression: Expression
  phrase: PhraseMatch
  onBack: () => void
}

const chipClass =
  'mb-1 inline-flex w-fit items-center gap-1 rounded-full border border-border bg-muted px-2.5 py-1 text-xs leading-5 text-muted-foreground transition-colors hover:text-foreground'

function PhraseDefinition({ language, expression, phrase, onBack }: PhraseProps) {
  const client = useQueryClient()
  const query = useQuery(dictionaryQuery(client, language, phrase.phrase))
  const [chosen, choose] = useState('')
  const entry = query.data
  const main = chosen || entry?.senses[0] || ''
  const options = entry?.senses.filter((sense) => sense !== main) ?? []
  const alternate = entry?.lemma && entry.lemma.toLowerCase() !== phrase.phrase.toLowerCase()
  const follow =
    query.isFetching && !main
      ? async () => {
          const result = await client.fetchQuery(dictionaryQuery(client, language, phrase.phrase))
          if (result) {
            return { gloss: result.senses[0], lemma: result.lemma, pronunciation: result.pronunciation }
          }
        }
      : undefined
  return (
    <>
      <button type="button" className={chipClass} onClick={onBack}>
        <span>{t('返回原词：', 'Back to: ')}</span>
        <span lang={language}>{expression.term}</span>
      </button>
      <h2 lang={language}>{phrase.phrase}</h2>
      {(alternate || entry?.pronunciation) && (
        <div lang={language} className="pronunciation">
          {alternate && entry.lemma}
          {alternate && entry?.pronunciation ? ' · ' : ''}
          {entry?.pronunciation}
        </div>
      )}
      {main ? (
        <p>{main}</p>
      ) : (
        !query.isFetching && <p className="no-definition">{t('本地暂无释义', 'No offline definition.')}</p>
      )}
      {options.length > 0 && (
        <details className="senses">
          <summary>{t('其他释义', 'Other definitions')}</summary>
          {options.map((sense) => (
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
        language={language}
        expression={{
          ...expression,
          kind: 'word',
          term: phrase.phrase,
          lemma: entry?.lemma || phrase.phrase,
          reading: entry?.pronunciation || '',
          meaning: main,
        }}
        follow={follow}
      />
    </>
  )
}

export function Definition({ language, expression, reference, dictionary, loading, follow }: Props) {
  const [chosen, choose] = useState('')
  const [active, setActive] = useState<PhraseState | null>(null)
  const phrase =
    active && active.term === expression.term && active.sentence === expression.sentence
      ? active.match
      : undefined
  const suggestion = useMemo(
    () => (phrase ? undefined : findPhraseAt(language, expression.sentence, expression.term)),
    [phrase, language, expression.sentence, expression.term],
  )
  if (phrase) {
    return (
      <PhraseDefinition
        language={language}
        expression={expression}
        phrase={phrase}
        onBack={() => setActive(null)}
      />
    )
  }
  const { term, meaning, lemma, reading } = expression
  const main = chosen || meaning
  const options = dictionary?.senses.filter((s) => s !== main) ?? []
  const alternate = lemma && lemma.toLowerCase() !== term.toLowerCase()
  const note = reference?.trim()
  return (
    <>
      {suggestion && (
        <button
          type="button"
          className={chipClass}
          onClick={() =>
            setActive({ term: expression.term, sentence: expression.sentence, match: suggestion })
          }
        >
          <span>{t('固定搭配：', 'Phrase: ')}</span>
          <span lang={language}>{suggestion.phrase}</span>
        </button>
      )}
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
