import { useEffect, useState } from 'react'
import { reviewQueue, type Word } from '../word'

// WebView timers accept a signed 32-bit delay. Long-term cards may be years away.
const maxTimer = 2_147_483_647

export function useDueCount(words?: readonly Word[]) {
  const [, refresh] = useState(0)
  const { remaining, nextDue } = reviewQueue(words ?? [], Date.now())
  useEffect(() => {
    if (!Number.isFinite(nextDue)) return
    let timer: number | undefined
    const check = () => {
      window.clearTimeout(timer)
      const remainingMs = nextDue - Date.now()
      if (remainingMs <= 0) refresh((value) => value + 1)
      else timer = window.setTimeout(check, Math.min(remainingMs, maxTimer))
    }
    check()
    // Backgrounded mobile WebViews can defer timers until after the next foreground frame.
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      window.clearTimeout(timer)
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [nextDue])
  return remaining
}
