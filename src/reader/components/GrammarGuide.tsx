import type { ReactNode } from 'react'
import type { Language } from '../../language/courses'
import { grammarSteps } from '../lib/grammarSteps'

interface Props {
  source: string
  explanation: string
  language: Language
}

export function GrammarGuide({ source, explanation, language }: Props) {
  function cite(text: string) {
    const parts: ReactNode[] = []
    let offset = 0
    for (const match of text.matchAll(/「[^「」]+」|“[^“”]+”|"[^"]+"/gu)) {
      const quote = match[0].slice(1, -1)
      if (!source.includes(quote)) continue
      parts.push(
        text.slice(offset, match.index),
        <strong key={match.index} lang={language}>
          {quote}
        </strong>,
      )
      offset = match.index + match[0].length
    }
    parts.push(text.slice(offset))
    return parts
  }

  return (
    <ol className="grammar-guide">
      {grammarSteps(explanation).map(({ offset, title, text, depth }) => (
        <li key={offset} data-depth={depth}>
          {title && <h3>{title}</h3>}
          {cite(text)}
        </li>
      ))}
    </ol>
  )
}
