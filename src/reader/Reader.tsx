import { Share2 } from 'lucide-react'
import { AnimatePresence, domAnimation, LazyMotion } from 'motion/react'
import { lazy, Suspense, useMemo, useState } from 'react'
import { Appearance, type SettingsProps } from '../appearance/Appearance'
import { type Typography, typographyFor, typographyPatch } from '../appearance/typography'
import { currentBookmark } from '../engine/bookmark'
import { useReaderPanel } from '../extensions/host'
import { t } from '../language/pairs'
import type { Book, ReadingPatch } from '../library/data'
import { Annotation } from './Annotation'
import { AutoReadBar } from './components/AutoReadBar'
import { Controls, type ReaderPanel } from './components/Controls'
import { Contents } from './components/NavigationDialog'
import { ReferenceDialog } from './components/ReferenceDialog'
import { SelectionTools } from './components/SelectionTools'
import { useAutoRead } from './hooks/useAutoRead'
import { useReader } from './hooks/useReader'
import './reader.css'

const ReadingGuide = lazy(async () => ({
  default: (await import('../onboarding/ReadingGuide')).ReadingGuide,
}))
const QuoteCardDialog = lazy(async () => ({
  default: (await import('./components/QuoteCardDialog')).QuoteCardDialog,
}))

interface ReaderProps extends SettingsProps {
  intro?: boolean
  book: Book
  update: (id: string, fields: ReadingPatch) => void
  leave: () => void
}

export function Reader({ book, prefs, change, leave, update, intro = false }: ReaderProps) {
  const [panel, setPanel] = useState<ReaderPanel | null>(null)
  const [quoteCard, setQuoteCard] = useState<{ quote: string; translation?: string } | null>(null)
  const extra = useReaderPanel({ prefs, change, intro })
  const [draft, preview] = useState<Partial<Typography>>()
  const current = useMemo(
    () => (draft ? { ...prefs, ...typographyPatch(prefs, book.id, draft) } : prefs),
    [book.id, draft, prefs],
  )
  const reader = useReader({
    book,
    prefs: current,
    blocked: intro || panel !== null || Boolean(quoteCard) || extra.blocked,
    leave,
    update,
  })
  const {
    container,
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
    extension,
    commitSelection,
  } = reader
  const autoRead = useAutoRead({
    flow: prefs.flow,
    atEnd: position.atEnd,
    blocked:
      intro ||
      panel !== null ||
      Boolean(quoteCard) ||
      extra.blocked ||
      Boolean(lookup) ||
      Boolean(extension) ||
      tools ||
      Boolean(reader.reference),
    containerRef: container,
    chapter: reader.chapter,
    onScrollStep: session?.scrollStep,
    onNextPage: () => session?.next(),
    onChangeFlow: (flow) => change({ flow }),
  })
  const marked = tools ? currentBookmark(book.bookmarks, position.cfi) : undefined
  function toggleMark() {
    const { chapter, progress, cfi } = position
    const bookmarks = marked
      ? book.bookmarks.filter((item) => item.cfi !== marked.cfi)
      : [...book.bookmarks, { chapter, progress, cfi }]
    update(book.id, { bookmarks })
  }
  function turn(direction: 'prev' | 'next') {
    close()
    session?.[direction]()
  }
  function jump(target: string | number) {
    close()
    showTools(false)
    setPanel(null)
    session?.goTo(target)
  }
  const dialogProps = { position, close: () => setPanel(null), jump }
  return (
    <main className="reading">
      {intro && reader.chapter && session && (
        <Suspense fallback={null}>
          <ReadingGuide chapter={reader.chapter} flow={prefs.flow} close={leave} showTools={showTools} />
        </Suspense>
      )}
      <div className="reading-area" style={reader.edgeStyle} data-dock={dock} data-flow={prefs.flow}>
        <button
          type="button"
          className="reveal-tools"
          aria-label={t('显示阅读菜单', 'Show reading menu')}
          onClick={blank}
        />
        <div className="book-surface" ref={container} />
        <button
          type="button"
          className="reveal-tools bottom-edge"
          aria-label={t('阅读选项', 'Reading options')}
          onClick={blank}
        />
        {error && (
          <div className="reader-error" role="alert">
            {error}
            <button type="button" className="secondary" onClick={() => (session ? setError('') : leave())}>
              {session ? t('关闭', 'Close') : t('返回书架', 'Back to library')}
            </button>
          </div>
        )}
        {!error && !session && <div className="reader-error">{t('正在打开…', 'Opening…')}</div>}
        <LazyMotion features={domAnimation}>
          <AnimatePresence>
            {lookup?.kind === 'selection' || extension ? (
              <SelectionTools
                key="selection"
                text={lookup?.text ?? ''}
                sentence={lookup?.sentence}
                bookTitle={book.title}
                extension={extension}
                select={commitSelection}
                close={close}
                extraAction={
                  lookup?.text.trim() ? (
                    <button
                      type="button"
                      className="selection-icon"
                      aria-label={t('分享卡片', 'Share card')}
                      title={t('分享卡片', 'Share card')}
                      onClick={() => setQuoteCard({ quote: lookup.text.trim() })}
                    >
                      <Share2 size={15} />
                    </button>
                  ) : null
                }
              />
            ) : (
              lookup && (
                <Annotation
                  key={JSON.stringify([lookup.kind, lookup.text, lookup.sentence, lookup.paragraph])}
                  dock={dock}
                  prefs={prefs}
                  openPanel={extra.openPanel}
                  resume={extra.resume}
                  lookup={lookup}
                  bookTitle={book.title}
                  close={close}
                  chapter={reader.chapter}
                  onShareQuote={setQuoteCard}
                />
              )
            )}
          </AnimatePresence>
        </LazyMotion>
        {autoRead.active && (
          <AutoReadBar
            mode={autoRead.mode}
            paused={autoRead.paused}
            dimmed={autoRead.dimmed}
            speedRatio={autoRead.speedRatio}
            pageSeconds={autoRead.pageSeconds}
            progressBarRef={autoRead.progressBarRef}
            canSlowDown={autoRead.canSlowDown}
            canSpeedUp={autoRead.canSpeedUp}
            onTogglePause={autoRead.togglePause}
            onSwitchMode={autoRead.switchMode}
            onAdjustSpeed={autoRead.adjustSpeed}
            onWake={autoRead.wake}
            onClose={autoRead.stop}
          />
        )}
        <Controls
          title={book.title}
          position={position}
          marked={Boolean(marked)}
          visible={tools && panel === null}
          session={session}
          fontSize={typographyFor(prefs, book.id).fontSize}
          actions={{
            panel: setPanel,
            leave,
            dismiss: () => showTools(false),
            toggleMark,
            turn,
            jump,
            resize: (fontSize) => change(typographyPatch(prefs, book.id, { fontSize })),
            autoRead: () => {
              showTools(false)
              autoRead.start()
            },
          }}
        />
      </div>
      {extra.panel}
      {quoteCard && (
        <Suspense fallback={null}>
          <QuoteCardDialog
            quote={quoteCard.quote}
            translation={quoteCard.translation}
            bookTitle={book.title}
            author={book.author || undefined}
            language={book.profile}
            close={() => setQuoteCard(null)}
          />
        </Suspense>
      )}
      {panel === 'settings' && (
        <Appearance
          bookId={book.id}
          prefs={prefs}
          preview={preview}
          change={change}
          close={() => {
            preview(undefined)
            dialogProps.close()
          }}
        />
      )}
      {panel === 'toc' && session && <Contents book={book} session={session} {...dialogProps} />}
      {reader.reference && <ReferenceDialog reference={reader.reference} close={reader.closeReference} />}
    </main>
  )
}
