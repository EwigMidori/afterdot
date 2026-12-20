import { ChevronDown } from 'lucide-react'
import { coversSentence, isSentence, type Word } from '../schema'

interface Props {
  word: Word
  open: boolean
  toggle: () => void
}

export function EntrySummary({ word, open, toggle }: Props) {
  const sentence = isSentence(word)
  const fullText = coversSentence(word)
  const title = sentence ? (fullText ? word.sentence : word.term) : word.lemma || word.term
  const detail = word.meaning || (fullText || sentence ? '' : word.sentence)
  return (
    <button
      type="button"
      className="learn-summary"
      aria-expanded={open}
      data-sentence={sentence || undefined}
      data-back-layer={open ? '' : undefined}
      aria-label={detail ? `${title} ${detail}` : title}
      onClick={toggle}
    >
      <strong>{title}</strong>
      {!open && detail && <span>{detail}</span>}
      <ChevronDown size={17} />
    </button>
  )
}
