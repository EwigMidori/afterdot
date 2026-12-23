import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useRef } from 'react'
import type { Language } from '../../language/courses'
import { japaneseReadings, languageLevels } from '../../language/lib/resources'
import { attachReadingTint } from '../../language/tint'
import type { Preferences } from '../../library/data'
import { useReadingStudy } from '../../study/ReadingStudy'
import { useInlineLabels } from './useInlineLabels'

interface ReaderOverlaysOptions {
  chapter: Document | undefined
  bookProfile: Language
  prefs: Preferences
  furigana: Preferences['furigana']
  blocked: boolean
  pauseLabels: boolean
}

export function useReaderOverlays({
  chapter,
  bookProfile,
  prefs,
  furigana: mode,
  blocked,
  pauseLabels,
}: ReaderOverlaysOptions) {
  const { hints, hintSnapshot } = useReadingStudy()
  const hintSnapshotRef = useRef(hintSnapshot)
  hintSnapshotRef.current = hintSnapshot
  const lastHintSignature = useRef(hintSnapshot.signature)
  const visible = useRef<Range>(undefined)
  const painter = useRef<ReturnType<typeof hints>>(undefined)
  const tintPainter = useRef<ReturnType<typeof attachReadingTint>>(undefined)
  const blockedRef = useRef(blocked)
  blockedRef.current = blocked

  const { data: levels } = useQuery(languageLevels(bookProfile))
  const { pure, profile, readingTint } = prefs
  const level = prefs.study[profile].level
  const { data: index } = useQuery(japaneseReadings(mode !== 'off'))
  const gloss = !pure && prefs.inlineGloss
  const publish = useInlineLabels(chapter, prefs, Boolean(gloss || mode !== 'off'), pauseLabels)

  useEffect(() => {
    if (!chapter || !levels || pure) return
    const readings = mode !== 'off' && index ? { mode, index } : undefined
    const layer = hints(chapter, { profile, level, pure, gloss, publish, readings }, levels)
    painter.current = layer
    lastHintSignature.current = hintSnapshotRef.current.signature
    if (visible.current) layer?.show(visible.current)
    return () => {
      layer?.dispose()
      painter.current = undefined
    }
  }, [chapter, levels, hints, pure, profile, level, gloss, publish, mode, index])

  useEffect(() => {
    if (lastHintSignature.current === hintSnapshot.signature) return
    lastHintSignature.current = hintSnapshot.signature
    painter.current?.update({ words: hintSnapshot.words, familiar: hintSnapshot.familiar })
  }, [hintSnapshot])

  const scrolled = prefs.flow === 'scrolled'
  useEffect(() => {
    if (!chapter || pure || readingTint === 'off') return
    const layer = attachReadingTint(chapter, { pure, profile, readingTint, scrolled })
    tintPainter.current = layer
    if (visible.current) layer?.show(visible.current, { immediate: true })
    const view = chapter.defaultView?.frameElement?.ownerDocument.defaultView
    const onResize = () => {
      if (blockedRef.current) {
        layer?.pause?.()
        return
      }
      if (visible.current) layer?.show(visible.current)
    }
    view?.addEventListener('resize', onResize)
    return () => {
      view?.removeEventListener('resize', onResize)
      layer?.dispose()
      tintPainter.current = undefined
    }
  }, [chapter, pure, profile, readingTint, scrolled])

  const wasBlocked = useRef(blocked)
  useEffect(() => {
    const previous = wasBlocked.current
    wasBlocked.current = blocked
    if (previous === blocked) return
    if (blocked) tintPainter.current?.pause?.()
    else if (visible.current && !pure && readingTint === 'beeline') {
      tintPainter.current?.show(visible.current)
    }
  }, [blocked, pure, readingTint])

  const onViewport = useCallback((range: Range) => {
    visible.current = range
    painter.current?.show(range)
    if (!blockedRef.current) tintPainter.current?.show(range)
  }, [])

  const resetViewport = useCallback(() => {
    visible.current = undefined
  }, [])

  return { levels, onViewport, resetViewport }
}
