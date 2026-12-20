import { explanationLanguage } from '../../language/pairs'
import { aliceGrammar } from '../../samples/alice-grammar'
import { gatsbyGrammar } from '../../samples/gatsby-grammar'
import { prideGrammar } from '../../samples/pride-grammar'
import { seaGrammar } from '../../samples/sea-grammar'

export function localGrammar(source: string) {
  if (explanationLanguage() === 'en') return seaGrammar.get(source) ?? null
  return (
    gatsbyGrammar.get(source) ??
    seaGrammar.get(source) ??
    aliceGrammar.get(source) ??
    prideGrammar.get(source) ??
    null
  )
}
