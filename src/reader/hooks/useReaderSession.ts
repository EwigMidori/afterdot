import {
  type Dispatch,
  type MutableRefObject,
  type SetStateAction,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
} from 'react'
import { mountReader, type ReaderLocation, type ReaderSession, type ReaderStyle } from '../../engine/reader'
import type { BookReference } from '../../engine/references'
import type { LevelIndex } from '../../language/lib/resources'
import { t } from '../../language/pairs'
import { type Book, type ReadingPatch, readFile } from '../../library/data'
import { bindSelection, type createSelectionBridge, type Lookup } from '../../selection'
import { bindGestures } from '../../shell/gestures'
import { bindReaderInput } from './useReaderInput'

export interface ReaderSessionOptions {
  activeDoc: MutableRefObject<Document | null>
  book: Book
  style: ReaderStyle
  blocked: boolean
  leave: () => void
  update: (id: string, fields: ReadingPatch) => void
  bridge: ReturnType<typeof createSelectionBridge>
  lookup: Lookup | null
  tools: boolean
  extension?: 'next' | 'prev'
  levels?: LevelIndex
  close: () => void
  blank: () => void
  onEdgeExtend?: (direction: 'prev' | 'next') => void
  showTools: (visible: boolean) => void
  setLookup: Dispatch<SetStateAction<Lookup | null>>
  setExtension: (direction: 'next' | 'prev' | undefined) => void
  setReference: (item: BookReference | undefined) => void
  setChapter: (doc: Document | undefined) => void
  onViewport: (range: Range) => void
  resetViewport: () => void
  onDocument?: (doc: Document) => void
  onLocation?: (location: ReaderLocation) => void
}

export function useReaderSession({
  activeDoc,
  book,
  style,
  blocked,
  leave,
  update,
  bridge,
  lookup,
  tools,
  extension,
  levels,
  close,
  blank,
  onEdgeExtend,
  showTools,
  setLookup,
  setExtension,
  setReference,
  setChapter,
  onViewport,
  resetViewport,
  onDocument,
  onLocation,
}: ReaderSessionOptions) {
  const container = useRef<HTMLDivElement>(null)
  const [session, setSession] = useState<ReaderSession>()
  const [error, setError] = useState('')
  const [position, setPosition] = useState<ReaderLocation>({
    cfi: book.cfi,
    chapter: '',
    progress: book.progress,
  })
  const [dock, setDock] = useState<'top' | 'bottom'>('bottom')

  // A saved position changes the Book object. Only a book change opens a new resource.
  const bookId = book.id
  const state = useEffectEvent(() => ({
    book,
    style,
    flow: style.flow,
    blocked,
    leave,
    lookup,
    tools,
    blank,
    onEdgeExtend,
    levels,
    extension,
  }))
  const relocate = useEffectEvent((id: string, location: ReaderLocation) => {
    if (id !== book.id) return
    setPosition(location)
    update(id, { cfi: location.cfi, progress: location.progress })
    onLocation?.(location)
  })
  const notifyDocument = useEffectEvent((doc: Document) => {
    onDocument?.(doc)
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
    const input = bindReaderInput({
      view: window,
      root,
      getState: state,
      getSession: () => loaded,
      getActiveDoc: () => activeDoc.current,
      close,
      showTools,
    })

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
        onViewport,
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
          resetViewport()
          if (!doc.documentElement.lang) doc.documentElement.lang = source.profile
          setChapter(doc)
          notifyDocument(doc)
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
            getFlow: () => state().flow,
            onEdgeExtend: (direction) => state().onEdgeExtend?.(direction),
            // Keep SelectionTools mounted while adjusting selection handles to avoid flicker.
            onSelecting: () => setLookup((current) => (current?.kind === 'selection' ? current : null)),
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
          const unbindDocInput = input.bindDocument(doc)
          dispose = () => {
            unbindGestures()
            detach()
            doc.removeEventListener('pointerdown', measure)
            unbindDocInput()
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
      input.dispose()
      dispose?.()
      abort.abort()
      activeDoc.current = null
      delete owner.dataset.reading
    }
  }, [
    bookId,
    close,
    bridge,
    onViewport,
    resetViewport,
    activeDoc,
    showTools,
    setLookup,
    setExtension,
    setReference,
    setChapter,
  ])

  const applyStyle = useEffectEvent((next: ReaderStyle) => session?.setStyle(next))
  useEffect(() => {
    applyStyle(style)
  }, [style])

  return { container, session, error, setError, position, dock, setDock }
}
