import { useMutation, useQueryClient } from '@tanstack/react-query'
import { FileUp } from 'lucide-react'
import { useRef, useState } from 'react'
import type { Language } from '../courses'
import { ListError, mergeFamiliar, readFamiliarFile } from '../lib/familiar'
import { languageLevels } from '../lib/resources'
import './familiar-list.css'

export interface FamiliarProps {
  familiar: readonly string[]
  saveFamiliar: (words: string[]) => Promise<void>
}

type Action = { kind: 'clear' } | { kind: 'import'; source: File | string }

export function FamiliarList({ profile, familiar, saveFamiliar }: FamiliarProps & { profile: Language }) {
  const [step, setStep] = useState<'idle' | 'paste' | 'confirm'>('idle')
  const [text, setText] = useState('')
  const input = useRef<HTMLInputElement>(null)
  const client = useQueryClient()
  const action = useMutation({
    mutationFn: async (op: Action) => {
      if (op.kind === 'clear') {
        await saveFamiliar([])
        return '已清空导入的熟词'
      }
      const content = typeof op.source === 'string' ? op.source : await readFamiliarFile(op.source)
      const levels = await client.ensureQueryData(languageLevels(profile))
      const { entries, added, skipped } = await mergeFamiliar(content, profile, levels, familiar)
      if (added > 0) await saveFamiliar(entries)
      const count = added > 0 ? `新增 ${added} 个熟词` : '这些词已在熟词表中'
      return skipped > 0 ? `${count}，已跳过 ${skipped} 个无效词条` : count
    },
    onSuccess: () => {
      setStep('idle')
      setText('')
    },
  })
  const choose = (next: typeof step) => {
    action.reset()
    setStep(next)
  }
  return (
    <section className="familiar-list" aria-label="熟词表">
      <div className="flex items-center gap-3">
        <span className="mr-auto">熟词表 · {familiar.length}</span>
        {step === 'idle' && (
          <>
            {familiar.length > 0 && (
              <button type="button" className="text-destructive" onClick={() => choose('confirm')}>
                清空
              </button>
            )}
            <button type="button" className="secondary" onClick={() => choose('paste')}>
              导入熟词
            </button>
          </>
        )}
      </div>
      {step === 'confirm' && (
        <>
          <p>确认清空导入的 {familiar.length} 个熟词？收藏和复习记录会保留。</p>
          <div className="actions">
            <button
              type="button"
              data-back-layer
              className="secondary"
              disabled={action.isPending}
              onClick={() => choose('idle')}
            >
              取消
            </button>
            <button
              type="button"
              className="danger"
              disabled={action.isPending}
              onClick={() => action.mutate({ kind: 'clear' })}
            >
              确认清空
            </button>
          </div>
        </>
      )}
      {step === 'paste' && (
        <>
          <textarea
            aria-label="粘贴熟词"
            placeholder="每行一个单词或短语"
            value={text}
            rows={4}
            onChange={(e) => setText(e.currentTarget.value)}
            disabled={action.isPending}
          />
          <input
            type="file"
            ref={input}
            hidden
            accept=".txt,text/plain"
            aria-label="选择熟词表文件"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) action.mutate({ kind: 'import', source: file })
            }}
          />
          <div className="flex items-center gap-3">
            <button
              type="button"
              className="mr-auto flex items-center gap-1 text-primary"
              disabled={action.isPending}
              onClick={() => input.current?.click()}
            >
              <FileUp size={17} />
              选择 TXT
            </button>
            <button type="button" data-back-layer disabled={action.isPending} onClick={() => choose('idle')}>
              取消
            </button>
            <button
              type="button"
              className="primary"
              disabled={!text.trim() || action.isPending}
              onClick={() => action.mutate({ kind: 'import', source: text })}
            >
              确认导入
            </button>
          </div>
        </>
      )}
      {action.isPending && <p role="status">正在更新熟词表…</p>}
      {action.data && <p role="status">{action.data}</p>}
      {action.isError && (
        <p role="alert" className="text-destructive">
          {action.error instanceof ListError ? action.error.message : '更新失败，请检查本地存储后重试'}
        </p>
      )}
    </section>
  )
}
