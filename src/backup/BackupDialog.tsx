import { ArchiveRestore, FileDown, LoaderCircle } from 'lucide-react'
import { type ReactNode, useRef } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { courses, languages } from '../language/courses'
import { explanationLanguage, t } from '../language/pairs'
import type { Preferences } from '../library/data'
import { useBackup } from './hooks/useBackup'
import './backup.css'

interface Props {
  localTitle?: string
  extra?: ReactNode
  busy?: boolean
  prefs: Preferences
  close: () => void
}
const titles = {
  idle: t('备份与恢复', 'Backup & restore'),
  done: t('备份与恢复', 'Backup & restore'),
  failed: t('备份与恢复', 'Backup & restore'),
  exporting: t('导出备份', 'Export backup'),
  finalizing: t('导出备份', 'Export backup'),
  reading: t('检查备份', 'Inspect backup'),
  review: t('恢复预览', 'Restore preview'),
  confirm: t('确认替换本机数据？', 'Replace local data?'),
  restoring: t('恢复备份', 'Restore backup'),
}
export function BackupDialog({ prefs, close, localTitle, extra, busy = false }: Props) {
  const input = useRef<HTMLInputElement>(null)
  const { screen, start, dismiss, back, cancel, confirm, committing } = useBackup(prefs, close)
  return (
    <Dialog
      title={titles[screen.step]}
      close={() => {
        if (!busy) dismiss()
      }}
      back={() => {
        if (!busy) back()
      }}
    >
      {screen.step === 'idle' || screen.step === 'failed' || screen.step === 'done' ? (
        <>
          {localTitle && <h3 className="mb-2 text-sm font-medium text-muted-foreground">{localTitle}</h3>}
          <div className="menu-nav">
            <button type="button" disabled={busy} onClick={() => start({ kind: 'export' })}>
              <FileDown aria-hidden="true" />
              {t('导出完整备份', 'Export full backup')}
              <small aria-hidden="true">ZIP</small>
            </button>
            <button type="button" disabled={busy} onClick={() => input.current?.click()}>
              <ArchiveRestore aria-hidden="true" />
              {t('从备份恢复', 'Restore from backup')}
            </button>
          </div>
          <input
            ref={input}
            hidden
            disabled={busy}
            type="file"
            accept=".zip,application/zip,application/x-zip-compressed"
            aria-label={t('选择备份文件', 'Choose backup file')}
            onChange={(event) => {
              const file = event.currentTarget.files?.[0]
              event.currentTarget.value = ''
              if (!busy && file) start({ kind: 'review', source: file })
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
          {extra}
        </>
      ) : screen.step === 'review' || screen.step === 'confirm' ? (
        <>
          <p className="text-muted-foreground">
            {t('备份时间', 'Backed up')}{' '}
            {new Date(screen.preview.info.createdAt).toLocaleString(
              explanationLanguage() === 'en' ? 'en-US' : 'zh-CN',
              {
                dateStyle: 'medium',
                timeStyle: 'short',
              },
            )}
          </p>
          <dl className="backup-summary">
            {languages.options.map((id) => {
              const { books, words, familiar } = screen.preview.info.libraries[id]
              return (
                <div key={id}>
                  <dt>{courses[id].label}</dt>
                  <dd>
                    {t(
                      `${books.length} 本书 · ${words.length} 个词条 · ${familiar.length} 个熟词`,
                      `${books.length} ${books.length === 1 ? 'book' : 'books'} · ${words.length} ${words.length === 1 ? 'word' : 'words'} · ${familiar.length} familiar`,
                    )}
                  </dd>
                </div>
              )
            })}
            <div>
              <dt>{t('查询缓存', 'Lookup cache')}</dt>
              <dd>
                {t(
                  `${screen.preview.info.cache.length} 条`,
                  `${screen.preview.info.cache.length} ${screen.preview.info.cache.length === 1 ? 'entry' : 'entries'}`,
                )}
              </dd>
            </div>
          </dl>
          <p>
            {screen.step === 'review'
              ? t('恢复会替换本机所有语言档案。', 'Restoring replaces all language profiles on this device.')
              : t('替换后无法撤销。', 'This cannot be undone.')}
          </p>
          <div className="actions">
            <button type="button" className="secondary" onClick={cancel}>
              {t('取消', 'Cancel')}
            </button>
            {screen.step === 'review' ? (
              <button type="button" className="secondary" onClick={() => confirm(screen.preview)}>
                {t('继续恢复', 'Continue')}
              </button>
            ) : (
              <button
                type="button"
                className="danger"
                onClick={() => start({ kind: 'restore', preview: screen.preview })}
              >
                {t('确认替换', 'Replace')}
              </button>
            )}
          </div>
        </>
      ) : (
        <>
          <p role="status" className="flex items-center gap-3">
            <LoaderCircle className="motion-safe:animate-spin" size={20} />
            {screen.step === 'reading'
              ? t('正在检查书籍和学习记录…', 'Checking books and study data…')
              : screen.step === 'restoring'
                ? t('正在恢复，请保持应用打开…', 'Restoring. Keep the app open…')
                : screen.step === 'finalizing'
                  ? t('正在完成保存…', 'Finishing save…')
                  : screen.progress === undefined
                    ? t('正在整理书籍和学习记录…', 'Preparing books and study data…')
                    : t(`正在写入备份 ${screen.progress}%`, `Writing backup ${screen.progress}%`)}
          </p>
          {!committing && (
            <div className="actions">
              <button type="button" className="secondary" onClick={cancel}>
                {t('取消', 'Cancel')}
              </button>
            </div>
          )}
        </>
      )}
    </Dialog>
  )
}
