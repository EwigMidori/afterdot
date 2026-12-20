import { Check, RotateCcw, Trash2 } from 'lucide-react'
import { useState } from 'react'
import type { WordRemover, WordWriter } from '../actions'
import { useLearningSave } from '../hooks/useLearningSave'
import { defineWord, toggleKnown, type Word } from '../word'
import { WordDetails } from './WordDetails'

interface Props {
  word: Word
  definition: string
  actions: {
    edit: (text: string) => void
    save: WordWriter
    remove: WordRemover
  }
}

export function WordEditor({ word, definition, actions }: Props) {
  const [deleting, setDeleting] = useState(false)
  const commit = useLearningSave()
  const dirty = definition !== word.meaning
  const known = word.status === 'known'
  const valid = Boolean(definition.trim()) && definition.trim() !== word.meaning
  return (
    <form
      className="learn-editor"
      onSubmit={(event) => {
        event.preventDefault()
        if (!deleting && valid) void commit.save(() => actions.save(defineWord(word, definition)))
      }}
    >
      <WordDetails word={word} />
      <textarea
        aria-label="释义"
        placeholder="填写语境释义"
        value={definition}
        onChange={(event) => actions.edit(event.currentTarget.value)}
        disabled={commit.busy || deleting}
        rows={2}
        required
      />
      {commit.error && (
        <p className="text-destructive" role="alert">
          保存失败，请检查设备空间后重试。
        </p>
      )}
      <div className="learn-actions" data-confirm={deleting || undefined}>
        {deleting ? (
          <>
            <span>删除词条、原句和复习记录？</span>
            <button type="button" data-back-layer disabled={commit.busy} onClick={() => setDeleting(false)}>
              取消
            </button>
            <button
              type="button"
              className="danger"
              disabled={commit.busy}
              onClick={() => void commit.save(() => actions.remove(word.id))}
            >
              确认删除
            </button>
          </>
        ) : (
          <>
            {(dirty || word.status === 'pending') && (
              <button type="submit" className="learn-primary" disabled={commit.busy || !valid}>
                {word.status === 'pending' ? '保存并加入复习' : '保存释义'}
              </button>
            )}
            {dirty ? (
              <button type="button" disabled={commit.busy} onClick={() => actions.edit(word.meaning)}>
                放弃修改
              </button>
            ) : (
              <button
                type="button"
                disabled={commit.busy}
                onClick={() => void commit.save(() => actions.save(toggleKnown(word)))}
              >
                {known ? <RotateCcw size={16} /> : <Check size={16} />}
                {known ? '取消熟词' : '标为熟词'}
              </button>
            )}
            <button
              type="button"
              className="learn-remove"
              aria-label="删除词条"
              disabled={commit.busy}
              onClick={() => {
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
