import { useCallback, useRef, useState } from 'react'
import type { ReaderLocation } from '../../engine/reader'
import type { BookReference } from '../../engine/references'
import type { Book, Preferences, ReadingPatch } from '../../library/data'
import { clearSelection, createSelectionBridge, freezeSelection, type Lookup } from '../../selection'
import { useReaderOverlays } from './useReaderOverlays'
import { useReaderSession } from './useReaderSession'
import { useReaderStyle } from './useReaderStyle'
import { useReadingTracker } from './useReadingTracker'

export interface ReaderOptions {
  book: Book
  prefs: Preferences
  blocked: boolean
  leave: () => void
  update: (id: string, fields: ReadingPatch) => void
  onDocument?: (doc: Document) => void
  onLocation?: (location: ReaderLocation) => void
}

export function useReader({ book, prefs, blocked, leave, update, onDocument, onLocation }: ReaderOptions) {
  const [chapter, setChapter] = useState<Document>()
  const [reference, setReference] = useState<BookReference>()
  const [tools, showTools] = useState(false)
  const [bridge] = useState(createSelectionBridge)
  const [extension, setExtension] = useState<'next' | 'prev'>()
  const [lookup, setLookup] = useState<Lookup | null>(null)
  const { style, edgeStyle, furigana } = useReaderStyle(prefs, book.id)
  const trackLocation = useReadingTracker({
    bookId: book.id,
    profile: book.profile,
    chapter,
    blocked: blocked || Boolean(reference),
  })
  const handleLocation = useCallback(
    (location: ReaderLocation) => {
      trackLocation(location)
      onLocation?.(location)
    },
    [trackLocation, onLocation],
  )
  const { levels, onViewport, resetViewport } = useReaderOverlays({
    chapter,
    bookProfile: book.profile,
    prefs,
    furigana,
    blocked,
    pauseLabels: blocked || tools || Boolean(reference || extension || lookup),
  })

  const activeDoc = useRef<Document | null>(null)
  const close = useCallback(() => {
    if (activeDoc.current) clearSelection(activeDoc.current)
    setLookup(null)
    setExtension(undefined)
    bridge.reset()
  }, [bridge])
  const blank = () => {
    if (lookup || extension) close()
    else showTools((value) => !value)
  }

  const extendRef = useRef<(direction: 'prev' | 'next') => void>(() => {})
  const { container, session, error, setError, position, dock, setDock } = useReaderSession({
    activeDoc,
    book,
    style,
    blocked: blocked || Boolean(reference),
    leave,
    update,
    bridge,
    lookup,
    tools,
    extension,
    levels,
    close,
    blank,
    onEdgeExtend: (direction) => extendRef.current(direction),
    showTools,
    setLookup,
    setExtension,
    setReference,
    setChapter,
    onViewport,
    resetViewport,
    onDocument,
    onLocation: handleLocation,
  })

  const canExtend = (direction: 'prev' | 'next') => {
    const atBoundary = direction === 'prev' ? position.atStart : position.atEnd
    return Boolean(!atBoundary && activeDoc.current && bridge.canExtend(activeDoc.current, direction))
  }
  const extend = (direction: 'prev' | 'next') => {
    const doc = activeDoc.current
    if (!doc || !session || !canExtend(direction) || !bridge.extend(doc, direction)) return
    setDock(direction === 'next' ? 'bottom' : 'top')
    setExtension(direction)
    session[direction]()
  }
  extendRef.current = (direction) => {
    if (canExtend(direction)) extend(direction)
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
