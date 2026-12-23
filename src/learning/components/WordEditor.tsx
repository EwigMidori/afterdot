import { Check, RotateCcw, Sparkles, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { readingCopy } from '../../extensions/host'
import { t } from '../../language/pairs'
import type { WordRemover, WordWriter } from '../actions'
import { useLearningSave } from '../hooks/useLearningSave'
import { entryLabels } from '../lib/entryLabels'
import { defineWord, toggleKnown, type Word } from '../word'
import { WordDetails } from './WordDetails'

interface Props {
  word: Word
  definition: string
  actions: {
    edit: (text: string) => void
    save: WordWriter
    remove: WordRemover
    beginRemoval?: () => void
    complete?: () => void
    busy?: boolean
    shareCard?: () => void
  }
}

export function WordEditor({ word, definition, actions }: Props) {
  const [deleting, setDeleting] = useState(false)
  const commit = useLearningSave()
  const dirty = definition !== word.meaning
  const known = word.status === 'known'
  const labels = entryLabels(word)
  const valid = Boolean(definition.trim()) && definition.trim() !== word.meaning
  return (
    <form
      className="learn-editor"
      onSubmit={(event) => {
        event.preventDefault()
        if (!deleting && valid) void commit.save(() => actions.save(defineWord(word, definition)))
      }}
    >
      <WordDetails word={word} onShareCard={actions.shareCard} />
      <textarea
        aria-label={labels.field}
        placeholder={labels.placeholder}
        value={definition}
        onChange={(event) => actions.edit(event.currentTarget.value)}
        disabled={commit.busy || deleting}
        rows={2}
        required
      />
      {commit.error && (
        <p className="text-destructive" role="alert">
          {t('保存失败，请检查设备空间后重试。', 'Could not save. Check your storage and try again.')}
        </p>
      )}
      <div className="learn-actions" data-confirm={deleting || undefined}>
        {deleting ? (
          <>
            <span>{labels.confirm}</span>
            <button type="button" data-back-layer disabled={commit.busy} onClick={() => setDeleting(false)}>
              {t('取消', 'Cancel')}
            </button>
            <button
              type="button"
              className="danger"
              disabled={commit.busy}
              onClick={() => void commit.save(() => actions.remove(word.id))}
            >
              {t('确认删除', 'Confirm deletion')}
            </button>
          </>
        ) : (
          <>
            {(dirty || (word.status === 'pending' && !actions.complete)) && (
              <button type="submit" className="learn-primary" disabled={commit.busy || !valid}>
                {word.status === 'pending' ? t('保存并加入复习', 'Save and start reviewing') : labels.save}
              </button>
            )}
            {dirty ? (
              <button type="button" disabled={commit.busy} onClick={() => actions.edit(word.meaning)}>
                {t('放弃修改', 'Discard changes')}
              </button>
            ) : (
              <>
                {word.status === 'pending' && actions.complete && (
                  <button
                    type="button"
                    className="learn-primary"
                    aria-label={labels.complete}
                    aria-description={readingCopy.completeDescription() || undefined}
                    disabled={commit.busy || actions.busy}
                    onClick={actions.complete}
                  >
                    <Sparkles size={16} />
                    {labels.complete}
                  </button>
                )}
                <button
                  type="button"
                  disabled={commit.busy}
                  onClick={() => void commit.save(() => actions.save(toggleKnown(word)))}
                >
                  {known ? <RotateCcw size={16} /> : <Check size={16} />}
                  {known ? labels.undo : labels.master}
                </button>
              </>
            )}
            <button
              type="button"
              className="learn-remove"
              aria-label={labels.remove}
              disabled={commit.busy}
              onClick={() => {
                actions.beginRemoval?.()
                setDeleting(true)
              }}
            >
              <Trash2 size={17} />
            </button>
          </>
        )}
      </div>
    </form>
  )
}
