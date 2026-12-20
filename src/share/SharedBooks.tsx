import { useIsMutating } from '@tanstack/react-query'
import { isTauri } from '@tauri-apps/api/core'
import { CircleAlert, CircleCheck, Copy } from 'lucide-react'
import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { t } from '../language/pairs'
import type { ShelfAccess } from '../library/shelfEdit'
import { type Notice, receive } from './receive'

export function SharedBooks({ shelf, paused = false }: { shelf: ShelfAccess; paused?: boolean }) {
  const [notice, setNotice] = useState<Notice>()
  const [visible, setVisible] = useState(() => !document.hidden)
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
    if (!isTauri()) return
    // Mobile WebViews can finish a write behind the share sheet. Only count
    // time when the result can be seen, and announce it on return.
    const events = new AbortController()
    const { signal } = events
    const hide = () => setVisible(false)
    const show = () => setVisible(!document.hidden)
    window.addEventListener('pagehide', hide, { signal })
    window.addEventListener('pageshow', show, { signal })
    window.addEventListener(
      'blur',
      () => {
        if (!document.hasFocus()) hide()
      },
      { signal },
    )
    window.addEventListener('focus', show, { signal })
    document.addEventListener('visibilitychange', show, { signal })
    return () => events.abort()
  }, [])

  useEffect(() => {
    if (!notice || !visible) return
    const timer = setTimeout(() => setNotice(undefined), notice.retry ? 15000 : 6000)
    return () => clearTimeout(timer)
  }, [notice, visible])
  if (!isTauri()) return null
  const Icon = notice?.kind === 'success' ? CircleCheck : notice?.kind === 'duplicate' ? Copy : CircleAlert
  return (
    <aside
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="pointer-events-none fixed inset-x-4 bottom-[calc(env(safe-area-inset-bottom)+5.5rem)] z-[100] mx-auto flex w-fit max-w-[min(28rem,calc(100vw-2rem))] items-center gap-3 rounded-xl bg-foreground px-4 py-3 text-background shadow-lg empty:p-0 empty:shadow-none"
    >
      {visible && notice && (
        <>
          <Icon aria-hidden="true" size={23} />
          <div className="min-w-0">
            {notice.filename && <bdi className="block truncate text-sm opacity-85">{notice.filename}</bdi>}
            <span className="whitespace-pre-line font-medium">{notice.message}</span>
          </div>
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
        </>
      )}
    </aside>
  )
}
