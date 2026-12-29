import { AnimatePresence, domAnimation, LazyMotion, m, useReducedMotion } from 'motion/react'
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

export function LearningView({
  mode,
  words,
  onSave,
  onDelete,
  onSaveBatch,
  onDeleteBatch,
  complete,
  automatic,
  navigate,
}: Props) {
  const [revealed, setRevealed] = useState<Revealed>()
  const reduced = useReducedMotion()
  const calm = reduced !== false
  const enterFrom = mode === 'vocab' ? 18 : -18

  return (
    <LazyMotion features={domAnimation}>
      <section className="learn">
        <AnimatePresence initial={false} mode="wait">
          <m.div
            key={mode}
            className="learn-view"
            initial={calm ? false : { opacity: 0, x: enterFrom }}
            animate={{ opacity: 1, x: 0 }}
            transition={calm ? { duration: 0 } : { duration: 0.19, ease: [0.19, 0.83, 0.25, 1] }}
          >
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
                onSaveBatch={onSaveBatch}
                onDeleteBatch={onDeleteBatch}
                complete={complete}
                back={navigate ? () => navigate('review') : undefined}
              />
            )}
          </m.div>
        </AnimatePresence>
      </section>
    </LazyMotion>
  )
}
