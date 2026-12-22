import { useQuery } from '@tanstack/react-query'
import { useCallback, useEffect, useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { mountReader, type ReaderLocation, type ReaderSession } from '../../engine/reader'
import type { BookReference } from '../../engine/references'
import { japaneseReadings, languageLevels } from '../../language/lib/resources'
import { t } from '../../language/pairs'
import { attachReadingTint } from '../../language/tint'
import type { ReadingPatch } from '../../library/data'
import { type Book, type Preferences, readFile } from '../../library/data'
import {
  bindSelection,
  clearSelection,
  createSelectionBridge,
  freezeSelection,
  type Lookup,
} from '../../selection'
import { bindReaderBack, handleBackKey } from '../../shell/back'
import { bindGestures } from '../../shell/gestures'
import { useReadingStudy } from '../../study/ReadingStudy'
import { useInlineLabels } from './useInlineLabels'
import { useReaderStyle } from './useReaderStyle'

interface ReaderOptions {
  book: Book
  prefs: Preferences
  blocked: boolean
  leave: () => void
  update: (id: string, fields: ReadingPatch) => void
}

export function useReader({ book, prefs, blocked, leave, update }: ReaderOptions) {
  const container = useRef<HTMLDivElement>(null)
  const activeDoc = useRef<Document | null>(null)
  const [chapter, setChapter] = useState<Document>()
  const [reference, setReference] = useState<BookReference>()
  const [tools, showTools] = useState(false)
  const [bridge] = useState(createSelectionBridge)
  const [extension, setExtension] = useState<'next' | 'prev'>()
  const { hints, hintSnapshot } = useReadingStudy()
  const hintSnapshotRef = useRef(hintSnapshot)
  hintSnapshotRef.current = hintSnapshot
  const lastHintSignature = useRef(hintSnapshot.signature)
  const visible = useRef<Range>(undefined)
  const painter = useRef<ReturnType<typeof hints>>(undefined)
  const tintPainter = useRef<ReturnType<typeof attachReadingTint>>(undefined)
  const blockedRef = useRef(blocked)
  blockedRef.current = blocked
  const { data: levels } = useQuery(languageLevels(book.profile))
  const { pure, profile, readingTint } = prefs
  const level = prefs.study[profile].level
  const [lookup, setLookup] = useState<Lookup | null>(null)
  const { style, edgeStyle, furigana: mode } = useReaderStyle(prefs, book.id)
  const { data: index } = useQuery(japaneseReadings(mode !== 'off'))
  const gloss = !pure && prefs.inlineGloss
  const publish = useInlineLabels(
    chapter,
    prefs,
    Boolean(gloss || mode !== 'off'),
    blocked || tools || Boolean(reference || extension || lookup),
  )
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
  const [session, setSession] = useState<ReaderSession>()
  const [error, setError] = useState('')
  const [position, setPosition] = useState<ReaderLocation>({
    cfi: book.cfi,
    chapter: '',
    progress: book.progress,
  })
  const [dock, setDock] = useState<'top' | 'bottom'>('bottom')
  const close = useCallback(() => {
    if (activeDoc.current) clearSelection(activeDoc.current)
    setLookup(null)
    setExtension(undefined)
    bridge.reset()
  }, [bridge])
  const canExtend = (direction: 'prev' | 'next') =>
    Boolean(activeDoc.current && bridge.canExtend(activeDoc.current, direction))
  const extend = (direction: 'prev' | 'next') => {
    const doc = activeDoc.current
    if (!doc || !session || !bridge.extend(doc, direction)) return
    setDock(direction === 'next' ? 'bottom' : 'top')
    setExtension(direction)
    session[direction]()
  }
  const commitSelection = (kind: 'word' | 'sentence') => {
    const doc = activeDoc.current
    if (!doc || !lookup) return
    if (kind === 'sentence') clearSelection(doc)
    else freezeSelection(doc)
    setLookup({
      ...lookup,
      selected: true,
      kind,
      sentence: kind === 'sentence' ? lookup.text : lookup.sentence,
    })
  }
  const blank = () => {
    if (lookup || extension) close()
    else showTools((value) => !value)
  }

  // A saved position changes the Book object. Only a book change opens a new resource.
  const bookId = book.id
  const state = useEffectEvent(() => ({
    book,
    style,
    blocked: blocked || Boolean(reference),
    leave,
    lookup,
    tools,
    blank,
    levels,
    extension,
  }))
  const relocate = useEffectEvent((id: string, location: ReaderLocation) => {
    if (id !== book.id) return
    setPosition(location)
    update(id, { cfi: location.cfi, progress: location.progress })
  })

  // Foliate detaches its body observer through iframe.contentDocument. Dispose
  // before React removes the iframe and its contentDocument becomes null.
  useLayoutEffect(() => {
    const root = container.current
    if (!root) return
    const owner = root.ownerDocument.documentElement
    owner.dataset.reading = 'true'
    const source = state().book
    const abort = new AbortController()
    let dispose: (() => void) | undefined
    let loaded: ReaderSession | undefined
    let wheelTime = -Infinity
    const unbindBack = bindReaderBack(window, () => {
      const current = state()
      if (current.blocked) return
      if (current.lookup || current.extension || activeDoc.current?.getSelection()?.type === 'Range') close()
      else if (current.tools) showTools(false)
      else if (!loaded?.returnFromLink()) current.leave()
    })
    const key = (e: KeyboardEvent) => {
      const current = state()
      if (e.currentTarget !== window) handleBackKey(window, e)
      if (current.blocked || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey || e.defaultPrevented) return
      if (e.target instanceof HTMLInputElement || (e.key === ' ' && e.target instanceof HTMLButtonElement))
        return
      if (e.key === 'm' || (e.key === 'Enter' && !(e.target instanceof HTMLButtonElement))) {
        current.blank()
        return
      }
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) {
        e.preventDefault()
        close()
        loaded?.next()
      }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) {
        e.preventDefault()
        close()
        loaded?.prev()
      }
    }
    const wheel = (event: WheelEvent) => {
      if (state().style.flow !== 'paginated' || event.ctrlKey) return
      const delta = Math.abs(event.deltaY) > Math.abs(event.deltaX) ? event.deltaY : event.deltaX
      if (!delta) return
      event.preventDefault()
      const now = performance.now()
      if (now - wheelTime < 300 || Math.abs(delta) < 2) return
      wheelTime = now
      close()
      if (delta > 0) loaded?.next()
      else loaded?.prev()
    }
    // Side margins lie outside the chapter iframe. Give them the same
    // behavior as a tap on empty space inside the chapter.
    const tapMargin = (event: MouseEvent) => {
      const current = state()
      if (event.target === root && !current.blocked) current.blank()
    }
    window.addEventListener('keydown', key)
    root.addEventListener('click', tapMargin)
    root.addEventListener('wheel', wheel, { passive: false })
    const start = async () => {
      const file = await readFile(source)
      const initialStyle = state().style
      loaded = await mountReader(root, file, {
        style: initialStyle,
        initialCfi: source.cfi,
        signal: abort.signal,
        canScrollChapter() {
          const current = state()
          return (
            !current.blocked && !current.tools && !current.extension && current.lookup?.kind !== 'selection'
          )
        },
        onLocation: (location) => relocate(bookId, location),
        onViewport(range) {
          visible.current = range
          painter.current?.show(range)
          if (!blockedRef.current) tintPainter.current?.show(range)
        },
        onLink: close,
        onReference(item) {
          close()
          showTools(false)
          setReference(item)
        },
        onTurn() {
          const doc = activeDoc.current
          if (!doc || bridge.direction || doc.getSelection()?.type === 'Range') return
          if (state().lookup?.kind !== 'selection' && state().lookup) close()
        },
        onDocument(doc) {
          dispose?.()
          if (!bridge.direction) {
            setLookup(null)
            setExtension(undefined)
          }
          activeDoc.current = doc
          visible.current = undefined
          if (!doc.documentElement.lang) doc.documentElement.lang = source.profile
          setChapter(doc)
          let nextDock: 'top' | 'bottom' = 'bottom'
          const measure = (event: PointerEvent) => {
            const frameTop = doc.defaultView?.frameElement?.getBoundingClientRect().top
            const rect = root.getBoundingClientRect()
            const y = event.clientY + (frameTop ?? rect.top) - rect.top
            nextDock = y > rect.height / 2 ? 'top' : 'bottom'
          }
          const detach = bindSelection(doc, {
            language: source.profile,
            bridge,
            getLevels: () => state().levels,
            onSelecting: () => setLookup(null),
            onLookup: (item) => {
              if (!item) {
                state().blank()
                return
              }
              showTools(false)
              setDock(nextDock)
              setExtension(undefined)
              setLookup(item)
            },
          })
          doc.addEventListener('pointerdown', measure)
          const unbindGestures = bindGestures(window, doc)
          doc.addEventListener('keydown', key)
          doc.addEventListener('wheel', wheel, { passive: false })
          dispose = () => {
            unbindGestures()
            detach()
            doc.removeEventListener('pointerdown', measure)
            doc.removeEventListener('keydown', key)
            doc.removeEventListener('wheel', wheel)
          }
        },
        onError: (e) => setError(e.message),
      })
      if (abort.signal.aborted) return
      const latestStyle = state().style
      if (initialStyle !== latestStyle) loaded.setStyle(latestStyle)
      setSession(loaded)
    }
    void start().catch((e) => {
      if (!abort.signal.aborted)
        setError(e instanceof Error ? e.message : t('无法打开这本书', 'Couldn’t open this book.'))
    })
    return () => {
      window.removeEventListener('keydown', key)
      root.removeEventListener('click', tapMargin)
      unbindBack()
      root.removeEventListener('wheel', wheel)
      dispose?.()
      abort.abort()
      activeDoc.current = null
      delete owner.dataset.reading
    }
  }, [bookId, close, bridge])

  const applyStyle = useEffectEvent((next: typeof style) => session?.setStyle(next))
  useEffect(() => {
    applyStyle(style)
  }, [style])
  return {
    container,
    chapter,
    edgeStyle,
    reference,
    closeReference: () => setReference(undefined),
    session,
    position,
    lookup,
    dock,
    close,
    error,
    setError,
    tools,
    showTools,
    blank,
    commitSelection,
    extend,
    canExtend,
    extension,
    levels,
  }
}
