import { type RefObject, useCallback, useEffect, useRef, useState } from 'react'

export type AutoReadMode = 'scroll' | 'page'
export type ScrollStepResult = 'scrolled' | 'next-section' | 'at-end'

export const SCROLL_SPEED_MIN = 20
export const SCROLL_SPEED_MAX = 120
export const SCROLL_SPEED_STEP = 10
export const SCROLL_SPEED_DEFAULT = 40

export const PAGE_SECONDS_MIN = 5
export const PAGE_SECONDS_MAX = 90
export const PAGE_SECONDS_STEP = 5
export const PAGE_SECONDS_DEFAULT = 20

const IDLE_FADE_MS = 3500
const TOUCH_PAUSE_THRESHOLD_PX = 10
const SECTION_COOLDOWN_MS = 450
const FLOW_SWITCH_GRACE_MS = 500

export interface UseAutoReadOptions {
  flow: 'paginated' | 'scrolled'
  atEnd?: boolean
  blocked: boolean
  containerRef: RefObject<HTMLDivElement | null>
  chapter?: Document
  onScrollStep?: (px: number) => ScrollStepResult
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

function isInsideAutoReadBar(target: EventTarget | null): boolean {
  return target instanceof Element && Boolean(target.closest('.auto-read-bar'))
}

export function useAutoRead({
  flow,
  atEnd = false,
  blocked,
  containerRef,
  chapter,
  onScrollStep,
  onNextPage,
  onChangeFlow,
}: UseAutoReadOptions) {
  const [active, setActive] = useState(false)
  const [paused, setPaused] = useState(false)
  const [mode, setMode] = useState<AutoReadMode>(flow === 'paginated' ? 'page' : 'scroll')
  const [scrollSpeed, setScrollSpeed] = useState(SCROLL_SPEED_DEFAULT)
  const [pageSeconds, setPageSeconds] = useState(PAGE_SECONDS_DEFAULT)
  const [dimmed, setDimmed] = useState(false)

  const progressBarRef = useRef<HTMLDivElement>(null)
  const wakeSentinel = useRef<WakeLockSentinelLike | null>(null)
  const fadeTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const switchingUntilRef = useRef(0)
  const nextPageRef = useRef(onNextPage)
  nextPageRef.current = onNextPage
  const scrollStepRef = useRef(onScrollStep)
  scrollStepRef.current = onScrollStep

  const setBarProgress = useCallback((ratio: number) => {
    const el = progressBarRef.current
    if (el) {
      el.style.transform = `scaleX(${clamp(ratio, 0, 1)})`
    }
  }, [])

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
      const desiredFlow = targetMode === 'scroll' ? 'scrolled' : 'paginated'
      if (flow !== desiredFlow) {
        switchingUntilRef.current = Date.now() + FLOW_SWITCH_GRACE_MS
        onChangeFlow(desiredFlow)
      }
      setMode(targetMode)
      setBarProgress(0)
      setPaused(false)
      setActive(true)
      scheduleFade()
    },
    [flow, onChangeFlow, setBarProgress, scheduleFade],
  )

  const stop = useCallback(() => {
    clearTimeout(fadeTimer.current)
    setActive(false)
    setPaused(false)
    setBarProgress(0)
    setDimmed(false)
    releaseWakeLock()
  }, [releaseWakeLock, setBarProgress])

  const togglePause = useCallback(() => {
    setPaused((prev) => {
      const next = !prev
      if (next) {
        clearTimeout(fadeTimer.current)
        setDimmed(false)
      } else {
        setBarProgress(0)
        scheduleFade()
      }
      return next
    })
  }, [scheduleFade, setBarProgress])

  const switchMode = useCallback(
    (nextMode: AutoReadMode) => {
      setMode(nextMode)
      setBarProgress(0)
      const desiredFlow = nextMode === 'scroll' ? 'scrolled' : 'paginated'
      if (flow !== desiredFlow) {
        switchingUntilRef.current = Date.now() + FLOW_SWITCH_GRACE_MS
        onChangeFlow(desiredFlow)
      }
      if (!paused) scheduleFade()
    },
    [flow, onChangeFlow, paused, scheduleFade, setBarProgress],
  )

  const adjustSpeed = useCallback(
    (delta: -1 | 1) => {
      if (mode === 'scroll') {
        setScrollSpeed((prev) => clamp(prev + delta * SCROLL_SPEED_STEP, SCROLL_SPEED_MIN, SCROLL_SPEED_MAX))
      } else {
        // Slower (-1) means more seconds per page; faster (+1) means fewer seconds per page.
        setPageSeconds((prev) => clamp(prev - delta * PAGE_SECONDS_STEP, PAGE_SECONDS_MIN, PAGE_SECONDS_MAX))
        setBarProgress(0)
      }
      if (!paused) scheduleFade()
    },
    [mode, paused, scheduleFade, setBarProgress],
  )

  // Auto-pause on overlay/dialog blocking or reaching the end of the book.
  useEffect(() => {
    if (!active || paused) return
    if (blocked) {
      setPaused(true)
      setDimmed(false)
      clearTimeout(fadeTimer.current)
      return
    }
    if (atEnd && Date.now() >= switchingUntilRef.current) {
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

  // Auto-pause on deliberate manual wheel or touch drag (> 10px) outside AutoReadBar.
  useEffect(() => {
    if (!active || paused) return
    let touchOrigin: { x: number; y: number } | null = null

    const pause = () => {
      setPaused(true)
      setDimmed(false)
      clearTimeout(fadeTimer.current)
    }
    const onWheel = (event: WheelEvent) => {
      if (!isInsideAutoReadBar(event.target)) pause()
    }
    const onTouchStart = (event: TouchEvent) => {
      if (isInsideAutoReadBar(event.target) || event.touches.length !== 1) {
        touchOrigin = null
        return
      }
      touchOrigin = { x: event.touches[0].clientX, y: event.touches[0].clientY }
    }
    const onTouchMove = (event: TouchEvent) => {
      if (!touchOrigin || isInsideAutoReadBar(event.target) || event.touches.length !== 1) return
      const dx = event.touches[0].clientX - touchOrigin.x
      const dy = event.touches[0].clientY - touchOrigin.y
      if (Math.hypot(dx, dy) >= TOUCH_PAUSE_THRESHOLD_PX) {
        touchOrigin = null
        pause()
      }
    }
    const clearTouch = () => {
      touchOrigin = null
    }

    const root = containerRef.current
    const targets: EventTarget[] = []
    if (root) targets.push(root)
    if (chapter) targets.push(chapter)
    for (const target of targets) {
      target.addEventListener('wheel', onWheel as EventListener, { passive: true })
      target.addEventListener('touchstart', onTouchStart as EventListener, { passive: true })
      target.addEventListener('touchmove', onTouchMove as EventListener, { passive: true })
      target.addEventListener('touchend', clearTouch, { passive: true })
      target.addEventListener('touchcancel', clearTouch, { passive: true })
    }
    return () => {
      for (const target of targets) {
        target.removeEventListener('wheel', onWheel as EventListener)
        target.removeEventListener('touchstart', onTouchStart as EventListener)
        target.removeEventListener('touchmove', onTouchMove as EventListener)
        target.removeEventListener('touchend', clearTouch)
        target.removeEventListener('touchcancel', clearTouch)
      }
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

  // Pure visual progression loop (0 React re-renders per frame).
  useEffect(() => {
    if (!active || paused || blocked) return
    if (atEnd && Date.now() >= switchingUntilRef.current) return
    let raf = 0
    let lastTime: number | null = null
    let remainder = 0
    let elapsedMs = 0
    let cooldownRemaining = 0

    const step = (now: number) => {
      if (lastTime === null) {
        lastTime = now
        raf = requestAnimationFrame(step)
        return
      }
      const dt = Math.min(200, Math.max(0, now - lastTime))
      lastTime = now

      if (mode === 'scroll') {
        if (cooldownRemaining > 0) {
          cooldownRemaining = Math.max(0, cooldownRemaining - dt)
        } else {
          remainder += (scrollSpeed * dt) / 1000
          const whole = Math.floor(remainder)
          if (whole >= 1) {
            remainder -= whole
            if (scrollStepRef.current) {
              const outcome = scrollStepRef.current(whole)
              if (outcome === 'next-section') {
                cooldownRemaining = SECTION_COOLDOWN_MS
                remainder = 0
              } else if (outcome === 'at-end' && Date.now() >= switchingUntilRef.current) {
                setPaused(true)
                setDimmed(false)
                clearTimeout(fadeTimer.current)
                return
              }
            } else {
              const target = findScrollTarget(containerRef.current, chapter)
              if (target) target.scrollTop += whole
            }
          }
        }
      } else {
        elapsedMs += dt
        const duration = pageSeconds * 1000
        if (elapsedMs >= duration) {
          elapsedMs = 0
          setBarProgress(0)
          nextPageRef.current()
        } else {
          setBarProgress(elapsedMs / duration)
        }
      }

      raf = requestAnimationFrame(step)
    }

    raf = requestAnimationFrame(step)
    return () => cancelAnimationFrame(raf)
  }, [active, paused, blocked, atEnd, mode, scrollSpeed, pageSeconds, containerRef, chapter, setBarProgress])

  useEffect(() => () => clearTimeout(fadeTimer.current), [])

  return {
    active,
    paused,
    mode,
    scrollSpeed,
    pageSeconds,
    dimmed,
    progressBarRef,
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
