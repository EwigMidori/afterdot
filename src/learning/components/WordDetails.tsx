import { useState } from 'react'
import { Context } from '../Context'
import { examplesOf } from '../lib/collection'
import type { Word } from '../word'
import { ReviewHistory } from './ReviewHistory'

export function WordDetails({ word }: { word: Word }) {
  const [cursor, setCursor] = useState(0)
  const examples = examplesOf(word)
  const example = examples[cursor] ?? examples[0]
  return (
    <>
      {example.reading && <span className="learn-source">{example.reading}</span>}
      <div className="learn-sources">
        <span className="learn-source">{example.bookTitle}</span>
        {examples.length > 1 && (
          <button
            type="button"
            aria-label="下一条例句"
            onClick={() => setCursor((cursor + 1) % examples.length)}
          >
            换一句 · {cursor + 1} / {examples.length}
          </button>
        )}
      </div>
      <Context word={example} />
      {example.translation && <p>{example.translation}</p>}
      <ReviewHistory word={word} />
    </>
  )
}
