import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import type { InlineMarks } from '../../language/lib/inline-marks'
import type { Preferences } from '../../library/data'
import { inlineOverlay } from '../gloss/overlay'
import { createGlossReader } from '../gloss/resolve'

const scrollFallbackMs = 180
const offlineDelayMs = 120
const onlineDelayMs = 700

export function useInlineLabels(
  chapter: Document | undefined,
  prefs: Preferences,
  enabled: boolean,
  paused: boolean,
) {
  const client = useQueryClient()
  const read = useMemo(() => createGlossReader(client), [client])
  const { flow, inlineGloss, profile, online } = prefs
  const scrolled = flow === 'scrolled'
  const prefsRef = useRef(prefs)
  prefsRef.current = prefs
  const pausedRef = useRef(paused)
  pausedRef.current = paused
  const marks = useRef<InlineMarks>(undefined)
  const [overlay, setOverlay] = useState<ReturnType<typeof inlineOverlay>>()
  const schedule = useRef<() => void>(undefined)
  const cancelPending = useRef<() => void>(undefined)
  const resume = useRef<() => void>(undefined)
  const publish = useMemo(
    () =>
      enabled
        ? (terms: InlineMarks) => {
            marks.current = terms
            schedule.current?.()
          }
        : undefined,
    [enabled],
  )
  useLayoutEffect(() => {
    if (!chapter || !enabled) {
      setOverlay(undefined)
      return
    }
    const mounted = inlineOverlay(chapter, scrolled)
    setOverlay(mounted)
    return () => {
      mounted?.layer.remove()
      setOverlay(undefined)
      marks.current = undefined
    }
  }, [chapter, enabled, scrolled])

  useLayoutEffect(() => {
    if (!chapter || !enabled || !overlay) return
    const { layer, viewport, draw, glosses } = overlay
    const doc = layer.ownerDocument
    const host = doc.defaultView
    if (!host) return
    let generation = 0
    let timer: number | undefined
    let frame: number | undefined
    let completedMarks: InlineMarks | undefined
    const stopPending = () => {
      generation++
      host.clearTimeout(timer)
      if (frame !== undefined) host.cancelAnimationFrame(frame)
      frame = undefined
    }
    const restart = () => {
      stopPending()
      const own = generation
      const current = () =>
        generation === own && layer.isConnected && !doc.hidden && chapter.getSelection()?.type !== 'Range'
      const batch = marks.current
      if (!batch || doc.hidden) return
      frame = host.requestAnimationFrame(() => {
        frame = undefined
        const measure = draw(batch)
        if (!inlineGloss) {
          if (glosses.childElementCount) glosses.replaceChildren()
          completedMarks = batch
          return
        }
        if (pausedRef.current || !current()) return
        if (!batch.terms.length) {
          if (glosses.childElementCount) glosses.replaceChildren()
          completedMarks = batch
          return
        }
        const delay = online ? onlineDelayMs : offlineDelayMs
        timer = host.setTimeout(() => {
          if (!current()) return
          const { targets, commit } = measure(profile)
          if (!targets.length) {
            commit()
            completedMarks = batch
            return
          }
          void read(targets, prefsRef.current, current)
            .then(() => {
              if (!current()) return
              delete layer.dataset.unavailable
              // Replace stale labels even when every new target resolves empty.
              commit()
              completedMarks = batch
            })
            .catch(() => {
              // Leave the original underline available for a tap.
              if (current()) layer.dataset.unavailable = 'true'
            })
        }, delay)
      })
    }
    const onScroll = () => {
      completedMarks = undefined
      // Cancel in-flight lookups while scrolling without wiping mounted glosses.
      stopPending()
      timer = host.setTimeout(restart, scrollFallbackMs)
    }
    const onResize = () => {
      completedMarks = undefined
      restart()
    }
    const onResume = () => {
      if (marks.current && completedMarks === marks.current) return
      restart()
    }
    schedule.current = restart
    cancelPending.current = stopPending
    resume.current = onResume
    restart()
    viewport.addEventListener('scroll', onScroll, { passive: true })
    doc.addEventListener('visibilitychange', restart)
    host.addEventListener('resize', onResize)
    return () => {
      stopPending()
      viewport.removeEventListener('scroll', onScroll)
      doc.removeEventListener('visibilitychange', restart)
      host.removeEventListener('resize', onResize)
      schedule.current = undefined
      cancelPending.current = undefined
      resume.current = undefined
    }
  }, [chapter, enabled, overlay, inlineGloss, profile, online, read])

  useEffect(() => {
    if (paused) cancelPending.current?.()
    else resume.current?.()
  }, [paused])

  return publish
}
