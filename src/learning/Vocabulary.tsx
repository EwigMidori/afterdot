import { BookOpen, ChevronDown, ChevronLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import type { VocabularyProps } from './actions'
import { ListPages } from './components/ListPages'
import { WordEditor } from './components/WordEditor'
import { filters, useVocabulary } from './hooks/useVocabulary'
import type { Word } from './word'

export function Vocabulary({ words, onSave, onDelete, back }: VocabularyProps & { back?: () => void }) {
  const { active, select, groups, visible, page, count, move } = useVocabulary(words)
  const heading = useRef<HTMLHeadingElement>(null)
  const [opened, setOpened] = useState<string>()
  const [drafts, setDrafts] = useState(() => new Map<string, string>())
  const edit = (word: Word, value: string) => {
    setDrafts((previous) => {
      const next = new Map(previous)
      if (value === word.meaning) next.delete(word.id)
      else next.set(word.id, value)
      return next
    })
  }
  const write = async (word: Word, save: () => void | Promise<void>) => {
    await save()
    edit(word, word.meaning)
    setOpened((current) => (current === word.id ? undefined : current))
  }
  return (
    <>
      <header className="learn-heading">
        <div className="learn-title">
          {back && (
            <button type="button" aria-label="返回复习" className="icon" onClick={back}>
              <ChevronLeft />
            </button>
          )}
          <h1 ref={heading}>词库</h1>
        </div>
        <fieldset className="learn-filters" aria-label="词汇状态">
          {filters.map(([key, label]) => (
            <button
              type="button"
              key={key}
              aria-pressed={active === key}
              onClick={() => {
                setOpened(undefined)
                select(key)
              }}
            >
              {label}
              <small>{groups[key].length}</small>
            </button>
          ))}
        </fieldset>
      </header>

      {visible.length === 0 && (
        <div className="learn-empty">
          <BookOpen size={32} strokeWidth={1.5} />
          <strong>
            {active === 'learning'
              ? '还没有学习中的词条'
              : active === 'pending'
                ? '暂无待补全的词条'
                : '暂无熟词'}
          </strong>
        </div>
      )}
      {visible.map((word) => (
        <article className="learn-row" key={word.id}>
          <button
            type="button"
            className="learn-summary"
            aria-expanded={opened === word.id}
            data-back-layer={opened === word.id ? '' : undefined}
            aria-label={`${word.lemma || word.term} ${word.meaning || word.sentence}`}
            onClick={() => setOpened(opened === word.id ? undefined : word.id)}
          >
            <strong>{word.lemma || word.term}</strong>
            <span>{word.meaning || word.sentence}</span>
            <ChevronDown size={17} />
          </button>
          {opened === word.id && (
            <WordEditor
              word={word}
              definition={drafts.get(word.id) ?? word.meaning}
              actions={{
                edit: (text) => edit(word, text),
                save: (updated) => write(word, () => onSave(updated)),
                remove: (id) => write(word, () => onDelete(id)),
              }}
            />
          )}
        </article>
      ))}
      <ListPages
        label="词条分页"
        page={page}
        count={count}
        move={(next) => {
          setOpened(undefined)
          move(next)
          heading.current?.scrollIntoView?.({ block: 'start' })
        }}
      />
    </>
  )
}
