import { ChevronDown } from 'lucide-react'
import { coversSentence, isSentence, type Word } from '../schema'

interface Selection {
  checked: boolean
  toggle: () => void
}

interface Props {
  word: Word
  open?: boolean
  toggle?: () => void
  selection?: Selection
}

export function EntrySummary({ word, open = false, toggle, selection }: Props) {
  const sentence = isSentence(word)
  const fullText = coversSentence(word)
  const title = sentence ? (fullText ? word.sentence : word.term) : word.lemma || word.term
  const detail = word.meaning || (fullText || sentence ? '' : word.sentence)
  const label = detail ? `${title} ${detail}` : title
  if (selection) {
    return (
      <label className="learn-summary learn-summary-select" data-sentence={sentence || undefined}>
        <input
          type="checkbox"
          checked={selection.checked}
          aria-checked={selection.checked}
          aria-label={label}
          onChange={selection.toggle}
        />
        <strong>{title}</strong>
        {detail && <span>{detail}</span>}
      </label>
    )
  }
  return (
    <button
      type="button"
      className="learn-summary"
      aria-expanded={open}
      data-sentence={sentence || undefined}
      data-back-layer={open ? '' : undefined}
      aria-label={label}
      onClick={toggle}
    >
      <strong>{title}</strong>
      {!open && detail && <span>{detail}</span>}
      <ChevronDown size={17} />
    </button>
  )
}
