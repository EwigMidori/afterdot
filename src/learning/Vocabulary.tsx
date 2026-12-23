import { BookOpen, ChevronLeft } from 'lucide-react'
import { lazy, Suspense, useRef, useState } from 'react'
import { useVocabularyTools } from '../extensions/host'
import { t } from '../language/pairs'
import type { VocabularyProps } from './actions'
import { EntrySummary } from './components/EntrySummary'
import { ListPages } from './components/ListPages'
import { ReadingStatsCard } from './components/ReadingStatsCard'
import { WordEditor } from './components/WordEditor'
import { filters, useVocabulary } from './hooks/useVocabulary'
import { isSentence } from './schema'
import type { Word } from './word'

const QuoteCardDialog = lazy(async () => ({
  default: (await import('../reader/components/QuoteCardDialog')).QuoteCardDialog,
}))

export function Vocabulary({
  words,
  onSave,
  onDelete,
  complete,
  back,
}: VocabularyProps & { back?: () => void }) {
  const { active, select, groups, visible, page, count, move } = useVocabulary(words)
  const heading = useRef<HTMLHeadingElement>(null)
  const [opened, setOpened] = useState<string>()
  const [quoteWord, setQuoteWord] = useState<Word | null>(null)
  const [drafts, setDrafts] = useState(() => new Map<string, string>())
  const tools = useVocabularyTools({
    words,
    pendingWords: groups.pending,
    active,
    drafts,
    complete,
    onSave,
  })
  const edit = (word: Word, value: string) => {
    tools.exclude(word.id)
    setDrafts((previous) => {
      const next = new Map(previous)
      if (value === word.meaning) next.delete(word.id)
      else next.set(word.id, value)
      return next
    })
  }
  const write = async (word: Word, save: () => void | Promise<void>) => {
    tools.exclude(word.id)
    await save()
    edit(word, word.meaning)
    setOpened((current) => (current === word.id ? undefined : current))
  }
  return (
    <>
      <header className="learn-heading">
        <div className="learn-title">
          {back && (
            <button
              type="button"
              aria-label={t('返回复习', 'Back to review')}
              className="icon"
              onClick={back}
            >
              <ChevronLeft />
            </button>
          )}
          <h1 ref={heading}>{t('词库', 'Vocabulary')}</h1>
        </div>
        <fieldset className="learn-filters" aria-label={t('词汇状态', 'Word status')}>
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

      {tools.toolbar}
      <ReadingStatsCard words={words} />
      {visible.length === 0 && (
        <div className="learn-empty">
          <BookOpen size={32} strokeWidth={1.5} />
          <strong>
            {active === 'learning'
              ? t('还没有学习中的词条', 'No words in progress yet')
              : active === 'pending'
                ? t('暂无待补全的词条', 'No pending words')
                : t('暂无已掌握的词条或句子', 'No mastered entries yet')}
          </strong>
        </div>
      )}
      {visible.map((word) => (
        <article className="learn-row" key={word.id}>
          <EntrySummary
            word={word}
            open={opened === word.id}
            toggle={() => setOpened(opened === word.id ? undefined : word.id)}
          />
          {opened === word.id && (
            <WordEditor
              word={word}
              definition={drafts.get(word.id) ?? word.meaning}
              actions={{
                edit: (text) => edit(word, text),
                save: (updated) => write(word, () => onSave(updated)),
                remove: (id) => write(word, () => onDelete(id)),
                beginRemoval: () => tools.exclude(word.id),
                complete: tools.completeWord ? () => tools.completeWord?.(word) : undefined,
                busy: tools.busy,
                shareCard: isSentence(word) ? () => setQuoteWord(word) : undefined,
              }}
            />
          )}
        </article>
      ))}
      <ListPages
        label={t('词条分页', 'Vocabulary pages')}
        page={page}
        count={count}
        move={(next) => {
          setOpened(undefined)
          move(next)
          heading.current?.scrollIntoView?.({ block: 'start' })
        }}
      />
      {quoteWord && (
        <Suspense fallback={null}>
          <QuoteCardDialog
            quote={quoteWord.term}
            translation={quoteWord.translation || quoteWord.meaning || undefined}
            bookTitle={quoteWord.bookTitle}
            close={() => setQuoteWord(null)}
          />
        </Suspense>
      )}
    </>
  )
}
