import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

export type AutoReadMode = 'scroll' | 'page'

export const SCROLL_SPEED_MIN = 20
export const SCROLL_SPEED_MAX = 120
export const SCROLL_SPEED_STEP = 10
export const SCROLL_SPEED_DEFAULT = 40

export const PAGE_SECONDS_MIN = 5
export const PAGE_SECONDS_MAX = 90
export const PAGE_SECONDS_STEP = 5
export const PAGE_SECONDS_DEFAULT = 20

const IDLE_FADE_MS = 3500

export interface UseAutoReadOptions {
  flow: 'paginated' | 'scrolled'
  atEnd?: boolean
  blocked: boolean
  containerRef: RefObject<HTMLDivElement | null>
  chapter?: Document
  onNextPage: () => void
  onChangeFlow: (flow: 'paginated' | 'scrolled') => void
}

interface WakeLockSentinelLike {
  release: () => Promise<void>
}

interface WakeLockNavigator {
  wakeLock?: {
    request: (type: 'screen') => Promise<WakeLockSentinelLike>
  }
}

export function findScrollTarget(container: HTMLElement | null, chapter?: Document): HTMLElement | null {
  const isScrollable = (el: Element | null | undefined): el is HTMLElement => {
    if (!(el instanceof HTMLElement)) return false
    return el.scrollHeight > el.clientHeight + 2
  }

  if (container) {
    const paginator = container.firstElementChild
    const shadow = paginator?.shadowRoot
    if (shadow) {
      const candidate = shadow.querySelector('#container')
      if (isScrollable(candidate)) return candidate
      for (const el of shadow.querySelectorAll('*')) {
        const style = el.ownerDocument.defaultView?.getComputedStyle(el)
        if (style && (style.overflowY === 'auto' || style.overflowY === 'scroll') && isScrollable(el)) {
          return el
        }
      }
    }
    if (isScrollable(container)) return container
  }

  const docEl = chapter?.scrollingElement
  if (isScrollable(docEl)) return docEl
  return null
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function useAutoRead({
  flow,
  atEnd = false,
  blocked,
  containerRef,
  chapter,
  onNextPage,
  onChangeFlow,
}: UseAutoReadOptions) {
  const [active, setActive] = useState(false)
  const [paused, setPaused] = useState(false)
  const [mode, setMode] = useState<AutoReadMode>(flow === 'paginated' ? 'page' : 'scroll')
  const [scrollSpeed, setScrollSpeed] = useState(SCROLL_SPEED_DEFAULT)
  const [pageSeconds, setPageSeconds] = useState(PAGE_SECONDS_DEFAULT)
  const [countdown, setCountdown] = useState(0)
  const [dimmed, setDimmed] = useState(false)

  const wakeSentinel = useRef<WakeLockSentinelLike | null>(null)
  const fadeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const nextPageRef = useRef(onNextPage)
  nextPageRef.current = onNextPage

  const releaseWakeLock = useCallback(() => {
    const sentinel = wakeSentinel.current
    wakeSentinel.current = null
    if (sentinel) {
      void sentinel.release().catch(() => {})
    }
  }, [])

  const scheduleFade = useCallback(() => {
    clearTimeout(fadeTimer.current)
    setDimmed(false)
    fadeTimer.current = setTimeout(() => {
      setDimmed(true)
    }, IDLE_FADE_MS)
  }, [])

  const wake = useCallback(() => {
    if (!active || paused) {
      clearTimeout(fadeTimer.current)
      setDimmed(false)
      return
    }
    scheduleFade()
  }, [active, paused, scheduleFade])

  const start = useCallback(
    (initialMode?: AutoReadMode) => {
      const targetMode = initialMode ?? (flow === 'paginated' ? 'page' : 'scroll')
      setMode(targetMode)
      setCountdown(0)
      setPaused(false)
      setActive(true)
      scheduleFade()
    },
    [flow, scheduleFade],
  )

  const stop = useCallback(() => {
    clearTimeout(fadeTimer.current)
    setActive(false)
    setPaused(false)
    setCountdown(0)
    setDimmed(false)
    releaseWakeLock()
  }, [releaseWakeLock])

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev
      if (next) {
        clearTimeout(fadeTimer.current)
        setDimmed(false)
      } else {
        setCountdown(0)
        scheduleFade()
      }
      return next
    })
  }, [scheduleFade])

  const switchMode = useCallback(
    (nextMode: AutoReadMode) => {
      setMode(nextMode)
      setCountdown(0)
      const desiredFlow = nextMode === 'scroll' ? 'scrolled' : 'paginated'
      if (flow !== desiredFlow) onChangeFlow(desiredFlow)
      if (!paused) scheduleFade()
    },
    [flow, onChangeFlow, paused, scheduleFade],
  )

  const adjustSpeed = useCallback(
    (delta: -1 | 1) => {
      if (mode === 'scroll') {
        setScrollSpeed((prev) => clamp(prev + delta * SCROLL_SPEED_STEP, SCROLL_SPEED_MIN, SCROLL_SPEED_MAX))
      } else {
        // Slower (-1) means more seconds per page; faster (+1) means fewer seconds per page.
        setPageSeconds((prev) => clamp(prev - delta * PAGE_SECONDS_STEP, PAGE_SECONDS_MIN, PAGE_SECONDS_MAX))
        setCountdown(0)
      }
      if (!paused) scheduleFade()
    },
    [mode, paused, scheduleFade],
  )

  // Auto-pause on overlay/dialog blocking or reaching the end of the book.
  useEffect(() => {
    if (!active || paused) return
    if (blocked || atEnd) {
      setPaused(true)
      setDimmed(false)
      clearTimeout(fadeTimer.current)
    }
  }, [active, paused, blocked, atEnd])

  // Auto-pause when the document goes to background.
  useEffect(() => {
    if (!active || paused) return
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') {
        setPaused(true)
        setDimmed(false)
        clearTimeout(fadeTimer.current)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)
    return () => document.removeEventListener('visibilitychange', onVisibility)
  }, [active, paused])

  // Auto-pause on manual wheel or touch interaction inside the reader surface.
  useEffect(() => {
    if (!active || paused) return
    const pauseFromInput = () => {
      setPaused(true)
      setDimmed(false)
      clearTimeout(fadeTimer.current)
    }
    const root = containerRef.current
    root?.addEventListener('wheel', pauseFromInput, { passive: true })
    root?.addEventListener('touchmove', pauseFromInput, { passive: true })
    chapter?.addEventListener('wheel', pauseFromInput, { passive: true })
    chapter?.addEventListener('touchmove', pauseFromInput, { passive: true })
    return () => {
      root?.removeEventListener('wheel', pauseFromInput)
      root?.removeEventListener('touchmove', pauseFromInput)
      chapter?.removeEventListener('wheel', pauseFromInput)
      chapter?.removeEventListener('touchmove', pauseFromInput)
    }
  }, [active, paused, containerRef, chapter])

  // Screen wake lock lifecycle while actively auto-reading.
  useEffect(() => {
    if (!active || paused) {
      releaseWakeLock()
      return
    }
    let cancelled = false
    const nav = navigator as WakeLockNavigator
    if (typeof nav.wakeLock?.request === 'function') {
      try {
        Promise.resolve(nav.wakeLock.request('screen'))
          .then((sentinel) => {
            if (cancelled) {
              void sentinel.release().catch(() => {})
              return
            }
            wakeSentinel.current = sentinel
          })
          .catch(() => {})
      } catch {
        // Ignore unsupported WebView wake lock errors.
      }
    }
    return () => {
      cancelled = true
      releaseWakeLock()
    }
  }, [active, paused, releaseWakeLock])

  // Visual progression loop (pure visual scrolling or timed page turn).
  useEffect(() => {
    if (!active || paused || blocked || atEnd) return
    let raf = 0
    let lastTime: number | null = null
    let remainder = 0
    let elapsedMs = 0

    const step = (now: number) => {
      if (lastTime === null) {
        lastTime = now
        raf = requestAnimationFrame(step)
        return
      }
      const dt = Math.min(200, Math.max(0, now - lastTime))
      lastTime = now

      if (mode === 'scroll') {
        const target = findScrollTarget(containerRef.current, chapter)
        if (target) {
          remainder += (scrollSpeed * dt) / 1000
          const whole = Math.floor(remainder)
          if (whole >= 1) {
            target.scrollTop += whole
            remainder -= whole
          }
        }
      } else {
        elapsedMs += dt
        const duration = pageSeconds * 1000
        if (elapsedMs >= duration) {
          elapsedMs = 0
          setCountdown(0)
          nextPageRef.current()
        } else {
          setCountdown(elapsedMs / duration)
        }
      }

      raf = requestAnimationFrame(step)
    }

    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [active, paused, blocked, atEnd, mode, scrollSpeed, pageSeconds, containerRef, chapter])

  useEffect(() => () => clearTimeout(fadeTimer.current), [])

  return {
    active,
    paused,
    mode,
    scrollSpeed,
    pageSeconds,
    countdown,
    dimmed,
    start,
    stop,
    togglePause,
    switchMode,
    adjustSpeed,
    wake,
    speedRatio: Number((scrollSpeed / SCROLL_SPEED_DEFAULT).toFixed(2)),
    canSlowDown: mode === 'scroll' ? scrollSpeed > SCROLL_SPEED_MIN : pageSeconds < PAGE_SECONDS_MAX,
    canSpeedUp: mode === 'scroll' ? scrollSpeed < SCROLL_SPEED_MAX : pageSeconds > PAGE_SECONDS_MIN,
  }
}
