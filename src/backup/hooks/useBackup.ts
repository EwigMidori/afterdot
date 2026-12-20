import { useMutation } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { t } from '../../language/pairs'
import type { Preferences } from '../../library/data'
import { exportBackup, restoreBackup, reviewBackup } from '../lib/device'
import { BackupError, messages, type Preview } from '../lib/manifest'

type Screen =
  | { step: 'idle' }
  | { step: 'exporting'; progress?: number }
  | { step: 'finalizing' }
  | { step: 'reading' }
  | { step: 'restoring' }
  | { step: 'review'; preview: Preview }
  | { step: 'confirm'; preview: Preview }
  | { step: 'done'; message: string }
  | { step: 'failed'; message: string }

type Action = { kind: 'export' } | { kind: 'review'; source: File } | { kind: 'restore'; preview: Preview }

export function useBackup(prefs: Preferences, close: () => void) {
  const [screen, setScreen] = useState<Screen>({ step: 'idle' })
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])
  const operation = useMutation({
    gcTime: 0,
    retry: false,
    networkMode: 'always',
    mutationFn: async ({ action, signal }: { action: Action; signal: AbortSignal }): Promise<Screen> => {
      if (action.kind === 'review')
        return { step: 'review', preview: await reviewBackup(action.source, signal) }
      if (action.kind === 'restore') {
        await restoreBackup(action.preview, prefs)
        return { step: 'done', message: t('恢复成功', 'Restore complete') }
      }
      const result = await exportBackup(
        prefs,
        (percent) => {
          if (!signal.aborted)
            setScreen(percent === 100 ? { step: 'finalizing' } : { step: 'exporting', progress: percent })
        },
        signal,
      )
      if (result === 'cancelled') return { step: 'idle' }
      return {
        step: 'done',
        message:
          result === 'saved'
            ? t('完整备份已保存', 'Backup saved')
            : t('备份已交给浏览器下载', 'Backup download started'),
      }
    },
    onSuccess: (result, { action, signal }) => {
      if (signal.aborted) return
      request.current = null
      setScreen(result)
      if (action.kind === 'restore') window.location.reload()
    },
    onError: (error, { signal }) => {
      if (signal.aborted) return
      request.current = null
      setScreen({
        step: 'failed',
        message: error instanceof BackupError ? messages[error.kind] : messages.source,
      })
    },
  })
  const start = (action: Action) => {
    if (request.current) return
    const controller = new AbortController()
    request.current = controller
    setScreen({
      step: action.kind === 'export' ? 'exporting' : action.kind === 'review' ? 'reading' : 'restoring',
    })
    operation.mutate({ action, signal: controller.signal })
  }
  const committing = screen.step === 'restoring' || screen.step === 'finalizing'
  const dismiss = () => {
    if (committing) return
    request.current?.abort()
    close()
  }
  const cancel = () => {
    if (committing) return
    request.current?.abort()
    request.current = null
    operation.reset()
    setScreen({ step: 'idle' })
  }
  return {
    screen,
    committing,
    start,
    dismiss,
    back: () => {
      if (screen.step === 'confirm') setScreen({ step: 'review', preview: screen.preview })
      else if (screen.step === 'review' || screen.step === 'reading' || screen.step === 'exporting') cancel()
      else dismiss()
    },
    cancel,
    confirm: (preview: Preview) => setScreen({ step: 'confirm', preview }),
  }
}
