import { Share2 } from 'lucide-react'
import { useState } from 'react'
import { t } from '../../language/pairs'
import { Context } from '../Context'
import { examplesOf } from '../lib/collection'
import { coversSentence, isSentence } from '../schema'
import type { Word } from '../word'
import { ReviewHistory } from './ReviewHistory'

export function WordDetails({ word, onShareCard }: { word: Word; onShareCard?: () => void }) {
  const [cursor, setCursor] = useState(0)
  const examples = examplesOf(word)
  const example = examples[cursor] ?? examples[0]
  const sentence = isSentence(word)
  return (
    <>
      {!sentence && example.reading && <span className="learn-source">{example.reading}</span>}
      <div className="learn-sources">
        <span className="learn-source">{example.bookTitle}</span>
        {examples.length > 1 && (
          <button
            type="button"
            aria-label={sentence ? t('下一个来源', 'Next source') : t('下一条例句', 'Next example')}
            onClick={() => setCursor((cursor + 1) % examples.length)}
          >
            {sentence ? t('切换来源', 'Next source') : t('换一句', 'Next example')} · {cursor + 1} /{' '}
            {examples.length}
          </button>
        )}
        {sentence && onShareCard && (
          <button
            type="button"
            className="learn-share-card"
            aria-label={t('分享卡片', 'Share card')}
            onClick={onShareCard}
          >
            <Share2 size={14} />
            <span>{t('分享卡片', 'Share card')}</span>
          </button>
        )}
      </div>
      {!sentence && (!coversSentence(example) || example.term !== (word.lemma || word.term)) && (
        <Context word={example} />
      )}
      {!sentence && example.translation && <p>{example.translation}</p>}
      <ReviewHistory word={word} />
    </>
  )
}
