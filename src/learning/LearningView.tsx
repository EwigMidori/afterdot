import { useState } from 'react'
import type { VocabularyProps } from './actions'
import { type Revealed, Review } from './Review'
import { Vocabulary } from './Vocabulary'
import './learning.css'

interface Props extends VocabularyProps {
  mode: 'vocab' | 'review'
  automatic?: boolean
  navigate?: (mode: 'review' | 'vocab') => void
}

export function LearningView({ mode, words, onSave, onDelete, complete, automatic, navigate }: Props) {
  const [revealed, setRevealed] = useState<Revealed>()
  return (
    <section className="learn">
      {mode === 'review' ? (
        <Review
          words={words}
          onSave={onSave}
          automatic={automatic}
          face={{ revealed, show: setRevealed }}
          openVocabulary={navigate ? () => navigate('vocab') : undefined}
        />
      ) : (
        <Vocabulary
          words={words}
          onSave={onSave}
          onDelete={onDelete}
          complete={complete}
          back={navigate ? () => navigate('review') : undefined}
        />
      )}
    </section>
  )
}
