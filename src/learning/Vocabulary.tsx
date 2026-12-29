import { BookOpen, ChevronLeft } from 'lucide-react'
import { lazy, Suspense, useMemo, useRef, useState } from 'react'
import { useVocabularyTools } from '../extensions/host'
import { t } from '../language/pairs'
import type { VocabularyProps } from './actions'
import { EntrySummary } from './components/EntrySummary'
import { ListPages } from './components/ListPages'
import { WordEditor } from './components/WordEditor'
import { useLearningSave } from './hooks/useLearningSave'
import { filters, useVocabulary } from './hooks/useVocabulary'
import { isSentence } from './schema'
import { toggleKnown, type Word } from './word'

const QuoteCardDialog = lazy(async () => ({
  default: (await import('../reader/components/QuoteCardDialog')).QuoteCardDialog,
}))

export function Vocabulary({
  words,
  onSave,
  onDelete,
  onSaveBatch,
  onDeleteBatch,
  complete,
  back,
}: VocabularyProps & { back?: () => void }) {
  const { active, select, groups, visible, page, count, move } = useVocabulary(words)
  const heading = useRef<HTMLHeadingElement>(null)
  const [opened, setOpened] = useState<string>()
  const [quoteWord, setQuoteWord] = useState<Word | null>(null)
  const [drafts, setDrafts] = useState(() => new Map<string, string>())
  const [batch, setBatch] = useState(false)
  const [selected, setSelected] = useState<ReadonlySet<string>>(() => new Set())
  const [confirming, setConfirming] = useState(false)
  const batchCommit = useLearningSave()
  const group = groups[active]
  const selectedIds = useMemo(() => {
    const available = new Set(group.map((word) => word.id))
    return [...selected].filter((id) => available.has(id))
  }, [selected, group])
  const selectedSet = useMemo(() => new Set(selectedIds), [selectedIds])
  const selectedWords = useMemo(() => group.filter((word) => selectedSet.has(word.id)), [group, selectedSet])
  const busy = batchCommit.busy
  const allVisibleSelected = visible.length > 0 && visible.every((word) => selectedSet.has(word.id))
  const allGroupSelected = group.length > 0 && selectedIds.length === group.length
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
  const leaveBatch = () => {
    setBatch(false)
    setConfirming(false)
    setSelected(new Set())
  }
  const toggleBatch = () => {
    if (batch) {
      leaveBatch()
      return
    }
    setOpened(undefined)
    setConfirming(false)
    setSelected(new Set())
    setBatch(true)
  }
  const chooseFilter = (key: Word['status']) => {
    setOpened(undefined)
    setConfirming(false)
    setSelected(new Set())
    select(key)
  }
  const toggleSelected = (id: string) => {
    setConfirming(false)
    const next = new Set(selectedIds)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    setSelected(next)
  }
  const selectVisible = () => {
    setConfirming(false)
    setSelected(new Set([...selectedIds, ...visible.map((word) => word.id)]))
  }
  const selectAllInFilter = () => {
    setConfirming(false)
    setSelected(new Set([...selectedIds, ...group.map((word) => word.id)]))
  }
  const clearSelected = () => {
    setConfirming(false)
    setSelected(new Set())
  }
  const persistBatch = async (changed: Word[]) => {
    const ok = await batchCommit.save(async () => {
      if (onSaveBatch) {
        await onSaveBatch(changed)
        return
      }
      for (const word of changed) await onSave(word)
    })
    if (!ok) return
    const changedIds = new Set(changed.map((word) => word.id))
    setSelected((previous) => new Set([...previous].filter((id) => !changedIds.has(id))))
    setConfirming(false)
  }
  const markKnown = () => {
    const changed = selectedWords.filter((word) => word.status !== 'known').map((word) => toggleKnown(word))
    if (changed.length > 0) void persistBatch(changed)
  }
  const moveToLearning = () => {
    const changed = selectedWords.filter((word) => word.status === 'known').map((word) => toggleKnown(word))
    if (changed.length > 0) void persistBatch(changed)
  }
  const removeSelected = async () => {
    const ids = selectedWords.map((word) => word.id)
    if (ids.length === 0) return
    const ok = await batchCommit.save(async () => {
      if (onDeleteBatch) {
        await onDeleteBatch(ids)
        return
      }
      for (const id of ids) await onDelete(id)
    })
    if (ok) leaveBatch()
  }
  const markableCount = selectedWords.filter((word) => word.status !== 'known').length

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
        <div className="learn-heading-tools">
          <fieldset className="learn-filters" aria-label={t('词汇状态', 'Word status')}>
            {filters.map(([key, label]) => (
              <button
                type="button"
                key={key}
                aria-pressed={active === key}
                disabled={batch && busy}
                onClick={() => chooseFilter(key)}
              >
                {label}
                <small>{groups[key].length}</small>
              </button>
            ))}
          </fieldset>
          {(words.length > 0 || batch) && (
            <button
              type="button"
              className="learn-batch-toggle"
              aria-pressed={batch}
              disabled={busy}
              onClick={toggleBatch}
            >
              {batch ? t('完成', 'Done') : t('批量管理', 'Select')}
            </button>
          )}
        </div>
      </header>

      {batch && (
        <fieldset className="learn-batch-bar" aria-label={t('批量操作', 'Batch actions')}>
          <div className="learn-batch-row">
            <span aria-live="polite">
              {t(`已选 ${selectedIds.length} 项`, `${selectedIds.length} selected`)}
            </span>
            <div className="learn-batch-select">
              <button type="button" disabled={busy || allVisibleSelected} onClick={selectVisible}>
                {t('全选本页', 'Select page')}
              </button>
              <button type="button" disabled={busy || allGroupSelected} onClick={selectAllInFilter}>
                {t(`全选当前筛选（全部 ${group.length} 项）`, `Select all in filter (${group.length})`)}
              </button>
              <button type="button" disabled={busy || selectedIds.length === 0} onClick={clearSelected}>
                {t('清空选择', 'Clear selection')}
              </button>
            </div>
          </div>
          {confirming && selectedIds.length > 0 ? (
            <div className="learn-batch-confirm">
              <span role="alert">
                {t(
                  `删除选中的 ${selectedIds.length} 个词条？删除后不可恢复`,
                  `Delete ${selectedIds.length} selected entries? This cannot be undone.`,
                )}
              </span>
              <div className="learn-batch-actions">
                <button type="button" disabled={busy} onClick={() => setConfirming(false)}>
                  {t('取消', 'Cancel')}
                </button>
                <button
                  type="button"
                  className="danger"
                  disabled={busy}
                  onClick={() => void removeSelected()}
                >
                  {t('确认删除', 'Confirm deletion')}
                </button>
              </div>
            </div>
          ) : (
            <div className="learn-batch-actions">
              <button type="button" disabled={busy || markableCount === 0} onClick={markKnown}>
                {t('标为已掌握', 'Mark as known')}
              </button>
              {active === 'known' && (
                <button type="button" disabled={busy || selectedWords.length === 0} onClick={moveToLearning}>
                  {t('移回学习中', 'Move to learning')}
                </button>
              )}
              <button
                type="button"
                className="learn-batch-delete"
                disabled={busy || selectedIds.length === 0}
                onClick={() => setConfirming(true)}
              >
                {t('批量删除', 'Delete selected')}
              </button>
            </div>
          )}
          {batchCommit.error && (
            <p className="learn-batch-error" role="alert">
              {t(
                '批量操作失败，请检查设备空间后重试。',
                'Could not update. Check your storage and try again.',
              )}
            </p>
          )}
        </fieldset>
      )}

      {tools.toolbar}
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
        <article
          className="learn-row"
          key={word.id}
          data-selected={batch && selectedSet.has(word.id) ? 'true' : undefined}
        >
          {batch ? (
            <EntrySummary
              word={word}
              selection={{
                checked: selectedSet.has(word.id),
                toggle: () => toggleSelected(word.id),
              }}
            />
          ) : (
            <>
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
            </>
          )}
        </article>
      ))}
      <ListPages
        label={t('词条分页', 'Vocabulary pages')}
        page={page}
        count={count}
        move={(next) => {
          if (busy) return
          setOpened(undefined)
          setConfirming(false)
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
