import { isTauri } from '@tauri-apps/api/core'
import { useEffect, useEffectEvent, useRef } from 'react'
import { backLayer, bindBack, requestBack } from './back'

// The browser owns one entry while there is something to dismiss. Closing
// sheets manually must not leave a trail of empty history entries.
export function useBackNavigation(view: Window, active: boolean, handle: () => void) {
  const route = useEffectEvent(() => {
    if (active) handle()
    return active
  })
  const syncHistory = useRef<() => void>(undefined)
  const hasRoute = useEffectEvent(() => active)

  useEffect(() => bindBack(view, route), [view])
  useEffect(() => {
    if (isTauri()) return
    const { document, history } = view
    const marked = () => history.state?.afterdot === 'back'
    let removing = false
    let frame = 0
    const sync = () => {
      if (removing) return
      if (hasRoute() || backLayer(document)) {
        if (!marked()) history.pushState({ afterdot: 'back' }, '')
      } else if (marked()) {
        removing = true
        history.back()
      }
    }
    const pop = () => {
      if (!removing && !marked()) requestBack(view)
      removing = false
      view.cancelAnimationFrame(frame)
      frame = view.requestAnimationFrame(sync)
    }
    view.addEventListener('popstate', pop)
    syncHistory.current = sync
    return () => {
      view.cancelAnimationFrame(frame)
      view.removeEventListener('popstate', pop)
      syncHistory.current = undefined
    }
  }, [view])
  useEffect(() => {
    const sync = syncHistory.current
    if (!sync) return
    sync()
    if (active) return
    const observer = new MutationObserver(sync)
    observer.observe(view.document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ['open'],
    })
    return () => observer.disconnect()
  }, [view, active])
}
