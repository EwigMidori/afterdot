import { useIsMutating } from '@tanstack/react-query'
import { isTauri } from '@tauri-apps/api/core'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { t } from '../language/pairs'
import type { ShelfAccess } from '../library/shelfEdit'
import { type Notice, receive } from './receive'

export function SharedBooks({ shelf, paused = false }: { shelf: ShelfAccess; paused?: boolean }) {
  const [notice, setNotice] = useState<Notice>()
  const retry = useRef<() => void>(undefined)
  const current = useEffectEvent(() => shelf)
  const restoring =
    useIsMutating({
      predicate: (mutation) => {
        if (mutation.options.mutationKey?.[0] === 'manual-backup') return true
        const vars = mutation.state.variables as { action?: { kind?: string } } | undefined
        return vars?.action?.kind === 'restore'
      },
    }) > 0
  const profile = shelf.profile
  useEffect(() => {
    if (!isTauri() || paused || restoring) return
    const receiver = receive({ ...current(), profile }, setNotice)
    retry.current = receiver.retry
    return () => {
      retry.current = undefined
      receiver.stop()
    }
  }, [profile, paused, restoring])

  useEffect(() => {
    if (!notice) return
    const timer = setTimeout(() => setNotice(undefined), notice.retry ? 15000 : 6000)
    return () => clearTimeout(timer)
  }, [notice])
  if (!notice) return null
  return (
    <aside
      role="status"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[100] mx-auto flex w-fit max-w-md items-center gap-3 rounded-xl bg-foreground px-4 py-3 text-sm text-background shadow-lg"
    >
      <span className="whitespace-pre-line">{notice.message}</span>
      {notice.retry && (
        <button
          type="button"
          className="pointer-events-auto shrink-0 font-semibold underline"
          disabled={paused || restoring}
          onClick={() => {
            setNotice(undefined)
            retry.current?.()
          }}
        >
          {t('重试', 'Retry')}
        </button>
      )}
    </aside>
  )
}
