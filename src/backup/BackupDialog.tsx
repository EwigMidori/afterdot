import { ArchiveRestore, FileDown, LoaderCircle } from 'lucide-react'
import { useRef } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { courses, languages } from '../language/courses'
import type { Preferences } from '../library/data'
import { useBackup } from './hooks/useBackup'
import './backup.css'

interface Props {
  prefs: Preferences
  close: () => void
}
const titles = {
  idle: '备份与恢复',
  done: '备份与恢复',
  failed: '备份与恢复',
  exporting: '导出备份',
  finalizing: '导出备份',
  reading: '检查备份',
  review: '恢复预览',
  confirm: '确认替换本机数据？',
  restoring: '恢复备份',
}
export function BackupDialog({ prefs, close }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const { screen, start, dismiss, back, cancel, confirm, committing } = useBackup(prefs, close)
  return (
    <Dialog title={titles[screen.step]} close={dismiss} back={back}>
      {screen.step === 'idle' || screen.step === 'failed' || screen.step === 'done' ? (
        <>
          <div className="menu-nav">
            <button type="button" onClick={() => start({ kind: 'export' })}>
              <FileDown aria-hidden="true" />
              导出完整备份<small aria-hidden="true">ZIP</small>
            </button>
            <button type="button" onClick={() => input.current?.click()}>
              <ArchiveRestore aria-hidden="true" />
              从备份恢复
            </button>
          </div>
          <input
            ref={input}
            hidden
            type="file"
            accept=".zip,application/zip,application/x-zip-compressed"
            aria-label="选择备份文件"
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (file) start({ kind: 'review', source: file })
            }}
          />
          {screen.step === 'failed' && (
            <p role="alert" className="text-destructive mt-4">
              {screen.message}
            </p>
          )}
          {screen.step === 'done' && (
            <p role="status" className="text-primary mt-4">
              {screen.message}
            </p>
          )}
        </>
      ) : screen.step === 'review' || screen.step === 'confirm' ? (
        <>
          <p className="text-muted-foreground">
            备份时间{' '}
            {new Date(screen.preview.info.createdAt).toLocaleString('zh-CN', {
              dateStyle: 'medium',
              timeStyle: 'short',
            })}
          </p>
          <dl className="backup-summary">
            {languages.options.map((id) => {
              const { books, words, familiar } = screen.preview.info.libraries[id]
              return (
                <div key={id}>
                  <dt>{courses[id].label}</dt>
                  <dd>
                    {books.length} 本书 · {words.length} 个词条 · {familiar.length} 个熟词
                  </dd>
                </div>
              )
            })}
            <div>
              <dt>查询缓存</dt>
              <dd>{screen.preview.info.cache.length} 条</dd>
            </div>
          </dl>
          <p>{screen.step === 'review' ? '恢复会替换本机所有语言档案。' : '替换后无法撤销。'}</p>
          <div className="actions">
            <button type="button" className="secondary" onClick={cancel}>
              取消
            </button>
            {screen.step === 'review' ? (
              <button type="button" className="secondary" onClick={() => confirm(screen.preview)}>
                继续恢复
              </button>
            ) : (
              <button
                type="button"
                className="danger"
                onClick={() => start({ kind: 'restore', preview: screen.preview })}
              >
                确认替换
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <p role="status" className="flex items-center gap-3">
            <LoaderCircle className="motion-safe:animate-spin" size={20} />
            {screen.step === 'reading'
              ? '正在检查书籍和学习记录…'
              : screen.step === 'restoring'
                ? '正在恢复，请保持应用打开…'
                : screen.step === 'finalizing'
                  ? '正在完成保存…'
                  : screen.progress === undefined
                    ? '正在整理书籍和学习记录…'
                    : `正在写入备份 ${screen.progress}%`}
          </p>
          {!committing && (
            <div className="actions">
              <button type="button" className="secondary" onClick={cancel}>
                取消
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>
  )
}
