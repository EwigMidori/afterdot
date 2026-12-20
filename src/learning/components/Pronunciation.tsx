import { t } from '../../language/pairs'
import type { Example } from '../schema'

export function Pronunciation({ example }: { example: Example }) {
  const base =
    example.lemma && example.lemma.toLowerCase() !== example.term.toLowerCase() ? example.lemma : ''
  if (!base && !example.reading) return null
  return (
    <span className="learn-source">
      {example.reading}
      {base && example.reading && ' · '}
      {base && t(`原形 ${base}`, `Base form ${base}`)}
    </span>
  )
}
