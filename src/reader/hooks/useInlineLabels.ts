import { useQueryClient } from '@tanstack/react-query'
import { useLayoutEffect, useMemo, useRef } from 'react'
import type { InlineMarks } from '../../language/lib/inline-marks'
import type { Preferences } from '../../library/data'
import { inlineOverlay } from '../gloss/overlay'
import { createGlossReader } from '../gloss/resolve'

export function useInlineLabels(
  chapter: Document | undefined,
  prefs: Preferences,
  enabled: boolean,
  paused: boolean,
) {
  const client = useQueryClient()
  const read = useMemo(() => createGlossReader(client), [client])
  const marks = useRef<InlineMarks>(undefined)
  const overlay = useRef<ReturnType<typeof inlineOverlay>>(undefined)
  const schedule = useRef<() => void>(undefined)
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
    if (!chapter || !enabled) return
    const mounted = inlineOverlay(chapter, prefs.flow === 'scrolled')
    overlay.current = mounted
    return () => {
      mounted?.layer.remove()
      overlay.current = undefined
      marks.current = undefined
    }
  }, [chapter, enabled, prefs.flow])

  useLayoutEffect(() => {
    if (!chapter || !enabled || !overlay.current) return
    const { layer, viewport, draw, glosses } = overlay.current
    const doc = layer.ownerDocument
    const host = doc.defaultView
    if (!host) return
    let generation = 0
    let timer: number | undefined
    let frame: number | undefined
    const cancel = () => {
      generation++
      host.clearTimeout(timer)
      if (frame !== undefined) host.cancelAnimationFrame(frame)
      if (glosses.childElementCount) glosses.replaceChildren()
    }
    const restart = () => {
      cancel()
      const own = generation
      const current = () =>
        generation === own && layer.isConnected && !doc.hidden && chapter.getSelection()?.type !== 'Range'
      const batch = marks.current
      if (!batch || doc.hidden) return
      frame = host.requestAnimationFrame(() => {
        const measure = draw(batch)
        if (!prefs.inlineGloss || paused || !batch.terms.length || !current()) return
        timer = host.setTimeout(() => {
          if (!current()) return
          void read(measure(prefs.profile), prefs, current).catch(() => {
            // Leave the original underline available for a tap.
            if (current()) layer.dataset.unavailable = 'true'
          })
        }, 700)
      })
    }
    const scroll = () => {
      cancel()
      // Normally onViewport publishes fresh marks first. Also handle a
      // canceled swipe that returns to the same position without relocation.
      timer = host.setTimeout(restart, 350)
    }
    schedule.current = restart
    restart()
    viewport.addEventListener('scroll', scroll, { passive: true })
    doc.addEventListener('visibilitychange', restart)
    host.addEventListener('resize', restart)
    return () => {
      cancel()
      viewport.removeEventListener('scroll', scroll)
      doc.removeEventListener('visibilitychange', restart)
      host.removeEventListener('resize', restart)
      schedule.current = undefined
    }
  }, [chapter, enabled, paused, prefs, read])
  return publish
}
