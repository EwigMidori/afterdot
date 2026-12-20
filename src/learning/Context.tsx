import type { Word } from './word'

export function Context({ word }: { word: Pick<Word, 'term' | 'sentence'> }) {
  const { term, sentence } = word
  const start = sentence.toLowerCase().indexOf(term.toLowerCase())
  const end = start + term.length
  return (
    <p className="learn-context">
      {start < 0 ? (
        <>
          <mark>{term}</mark>
          {sentence && (
            <>
              <br />
              {sentence}
            </>
          )}
        </>
      ) : (
        <>
          {sentence.slice(0, start)}
          <mark>{sentence.slice(start, end)}</mark>
          {sentence.slice(end)}
        </>
      )}
    </p>
  )
}
