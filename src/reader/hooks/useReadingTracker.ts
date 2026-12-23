import { useCallback, useEffect, useRef } from 'react'
import type { ReaderLocation } from '../../engine/reader'
import type { Language } from '../../language/courses'
import {
  type ReadingActivityDelta,
  readStoredReadingActivity,
  recordReadingActivity,
  writeStoredReadingActivity,
} from '../../library/storage/activity'

export const ACTIVE_WINDOW_MS = 60_000
export const FLUSH_INTERVAL_MS = 20_000
export const MAX_STEP_EN_WORDS = 800
export const MAX_STEP_JA_CHARS = 2_400
export const ACTIVITY_EVENT = 'afterdot:reading-activity-changed'
const DEVICE_ID_KEY = 'afterdot:activity-device-id'

export function localDateString(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export function estimateReadingUnits(text: string, profile: Language): number {
  const trimmed = text.trim()
  if (!trimmed) return 0
  if (profile === 'en') {
    const count = trimmed.match(/[A-Za-z0-9]+(?:['’-][A-Za-z0-9]+)*/g)?.length ?? 0
    return Math.min(MAX_STEP_EN_WORDS, count)
  }
  const chars = Array.from(trimmed.replace(/\s+/g, '')).length
  return Math.min(MAX_STEP_JA_CHARS, chars)
}

function estimatePageSliceUnits(doc: Document | undefined, profile: Language): number {
  const body = doc?.body
  if (!body) return 0
  const raw = body.textContent ?? ''
  const total = estimateReadingUnits(raw, profile)
  if (!total) return 0
  const view = doc.defaultView
  const pageWidth = view?.innerWidth || 0
  const pageHeight = view?.innerHeight || 0
  const horizontalPages = pageWidth > 0 ? Math.round(body.scrollWidth / pageWidth) : 1
  const verticalPages = pageHeight > 0 ? Math.round(body.scrollHeight / pageHeight) : 1
  const pages = Math.max(1, horizontalPages, verticalPages)
  return Math.max(1, Math.round(total / pages))
}

export function getActivityDeviceId(): string {
  try {
    const existing = window.localStorage.getItem(DEVICE_ID_KEY)
    if (existing && /^[a-zA-Z0-9_-]{1,64}$/.test(existing)) return existing
    const generated = `dev-${crypto.randomUUID().replace(/-/g, '').slice(0, 16)}`
    window.localStorage.setItem(DEVICE_ID_KEY, generated)
    return generated
  } catch {
    return 'local-reader'
  }
}

export interface TrackerDeps {
  profile: Language
  deviceId: string
  now?: () => number
  isVisible?: () => boolean
  isBlocked?: () => boolean
  persist: (delta: ReadingActivityDelta) => Promise<void>
}

export function createReadingTracker({
  profile,
  deviceId,
  now = () => Date.now(),
  isVisible = () => true,
  isBlocked = () => false,
  persist,
}: TrackerDeps) {
  let lastActiveAt = now()
  let pendingSeconds = 0
  let pendingEnWords = 0
  let pendingJaChars = 0
  let maxProgress = -1
  const seenCfis = new Set<string>()
  let flushing = false

  const touch = () => {
    lastActiveAt = now()
  }

  const tick = () => {
    if (!isVisible() || isBlocked()) return
    if (now() - lastActiveAt > ACTIVE_WINDOW_MS) return
    pendingSeconds += 1
  }

  const recordLocation = (location: Pick<ReaderLocation, 'cfi' | 'progress'>, units: number) => {
    touch()
    if (!location.cfi || seenCfis.has(location.cfi)) return
    seenCfis.add(location.cfi)
    if (location.progress < maxProgress) return
    maxProgress = location.progress
    if (units <= 0) return
    if (profile === 'en') pendingEnWords += Math.min(MAX_STEP_EN_WORDS, Math.round(units))
    else pendingJaChars += Math.min(MAX_STEP_JA_CHARS, Math.round(units))
  }

  const flush = async () => {
    if (flushing) return
    if (!pendingSeconds && !pendingEnWords && !pendingJaChars) return
    const delta: ReadingActivityDelta = {
      deviceId,
      date: localDateString(new Date(now())),
      seconds: pendingSeconds,
      enWords: pendingEnWords,
      jaChars: pendingJaChars,
    }
    pendingSeconds = 0
    pendingEnWords = 0
    pendingJaChars = 0
    flushing = true
    try {
      await persist(delta)
    } catch {
      pendingSeconds += delta.seconds ?? 0
      pendingEnWords += delta.enWords ?? 0
      pendingJaChars += delta.jaChars ?? 0
    } finally {
      flushing = false
    }
  }

  return {
    touch,
    tick,
    recordLocation,
    flush,
    pending: () => ({ seconds: pendingSeconds, enWords: pendingEnWords, jaChars: pendingJaChars }),
  }
}

async function persistReadingDelta(delta: ReadingActivityDelta) {
  const current = await readStoredReadingActivity()
  const next = recordReadingActivity(current, delta)
  await writeStoredReadingActivity(next)
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(ACTIVITY_EVENT))
}

export function useReadingTracker({
  bookId,
  profile,
  chapter,
  blocked,
}: {
  bookId: string
  profile: Language
  chapter: Document | undefined
  blocked: boolean
}) {
  const blockedRef = useRef(blocked)
  blockedRef.current = blocked
  const chapterRef = useRef(chapter)
  chapterRef.current = chapter

  const trackerRef = useRef<ReturnType<typeof createReadingTracker> | undefined>(undefined)
  // Recreate tracker cleanly when switching books or language profiles.
  useEffect(() => {
    if (!bookId) return
    const tracker = createReadingTracker({
      profile,
      deviceId: getActivityDeviceId(),
      isVisible: () => !document.hidden,
      isBlocked: () => blockedRef.current,
      persist: persistReadingDelta,
    })
    trackerRef.current = tracker
    const touch = () => tracker.touch()
    const onVisibility = () => {
      if (document.hidden) void tracker.flush()
      else tracker.touch()
    }
    const tickTimer = window.setInterval(() => tracker.tick(), 1000)
    const flushTimer = window.setInterval(() => void tracker.flush(), FLUSH_INTERVAL_MS)
    window.addEventListener('pointerdown', touch, { passive: true })
    window.addEventListener('keydown', touch, { passive: true })
    window.addEventListener('wheel', touch, { passive: true })
    document.addEventListener('visibilitychange', onVisibility)
    return () => {
      window.clearInterval(tickTimer)
      window.clearInterval(flushTimer)
      window.removeEventListener('pointerdown', touch)
      window.removeEventListener('keydown', touch)
      window.removeEventListener('wheel', touch)
      document.removeEventListener('visibilitychange', onVisibility)
      void tracker.flush()
      trackerRef.current = undefined
    }
  }, [bookId, profile])

  useEffect(() => {
    if (!chapter) return
    const touch = () => trackerRef.current?.touch()
    chapter.addEventListener('pointerdown', touch, { passive: true })
    chapter.addEventListener('keydown', touch, { passive: true })
    chapter.addEventListener('wheel', touch, { passive: true })
    chapter.addEventListener('scroll', touch, { passive: true })
    return () => {
      chapter.removeEventListener('pointerdown', touch)
      chapter.removeEventListener('keydown', touch)
      chapter.removeEventListener('wheel', touch)
      chapter.removeEventListener('scroll', touch)
    }
  }, [chapter])

  return useCallback(
    (location: ReaderLocation) => {
      const units = estimatePageSliceUnits(chapterRef.current, profile)
      trackerRef.current?.recordLocation(location, units)
    },
    [profile],
  )
}
