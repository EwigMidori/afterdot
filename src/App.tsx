import { AnimatePresence, domAnimation, LazyMotion, m, useReducedMotion } from 'motion/react'
import { lazy, Suspense, useEffect, useMemo, useState } from 'react'
import type { SettingsProps } from './appearance/Appearance'
import { defaultTypography, soothingTypography } from './appearance/typography'
import { Dialog } from './components/ui/Dialog'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { useWorkspacePrefs, useWorkspaceShell, WorkspaceFrame } from './extensions/host'
import { studySettings } from './language/courses'
import { explanationLanguage, t } from './language/pairs'
import { useDueCount } from './learning/hooks/useDueCount'
import { LearningView } from './learning/LearningView'
import type { Book } from './library/data'
import { Shelf } from './library/Shelf'
import { guideBook } from './library/storage/model'
import { useLibrary } from './library/useLibrary'
import { LanguageChoices } from './onboarding/LanguageChoices'
import { Welcome } from './onboarding/Welcome'
import { SettingsPage } from './settings/SettingsPage'
import { SharedBooks } from './share/SharedBooks'
import { requestReaderBack } from './shell/back'
import { destinations, type HomePage } from './shell/destinations'
import { Navigation } from './shell/Navigation'
import { useBackNavigation } from './shell/useBackNavigation'
import { useBookNavigation, usePreferences } from './shell/useSession'
import { useTabSwipe } from './shell/useTabSwipe'
import { ReadingStudyProvider } from './study/ReadingStudy'
import './shell/shell.css'

const Reader = lazy(async () => ({ default: (await import('./reader/Reader')).Reader }))
const readerEase: [number, number, number, number] = [0.2, 0.84, 0.22, 1]

export function App() {
  const { prefs, change, theme } = usePreferences(window.localStorage, document)
  const [intro, setIntro] = useState(() => window.sessionStorage.getItem('start-guide') === 'yes')
  useEffect(() => {
    window.sessionStorage.removeItem('start-guide')
  }, [])
  if (!prefs)
    return (
      <Welcome
        dark={theme === 'dark'}
        start={(pair, level, skip, focus) => {
          if (!skip && pair.explanationLanguage !== explanationLanguage())
            window.sessionStorage.setItem('start-guide', 'yes')
          else setIntro(!skip)
          change({
            ...pair,
            study: studySettings.parse({ [pair.profile]: { level } }),
            ...(focus?.soothing
              ? {
                  typography: {
                    [pair.profile]: {
                      ...defaultTypography(pair.profile),
                      ...soothingTypography(pair.profile),
                    },
                    books: {},
                  },
                }
              : {}),
            ...(focus?.readingTint ? { readingTint: focus.readingTint } : {}),
          })
        }}
      />
    )
  return <Workspace key={prefs.profile} prefs={prefs} change={change} intro={intro} setIntro={setIntro} />
}

function Workspace({
  prefs: device,
  change: save,
  intro,
  setIntro,
}: SettingsProps & { intro: boolean; setIntro: (open: boolean) => void }) {
  const workspace = useWorkspacePrefs(device, save)
  const { prefs, change, complete } = workspace
  const [page, setPage] = useState<HomePage>('shelf')
  const [profilesOpen, showProfiles] = useState(false)
  const { opened, open: showBook, leave } = useBookNavigation(window)
  const {
    state,
    error,
    clearError,
    update,
    touchOpened,
    add,
    remove,
    restoreClassic,
    editShelf,
    saveWord,
    saveWordsBatch,
    deleteWord,
    deleteWordsBatch,
    reload,
    saveFamiliar,
    report,
  } = useLibrary(prefs.profile, opened)
  const allWords = state.status === 'ready' ? state.library.words : undefined
  const words = useMemo(
    () => allWords?.filter((word) => word.explanationLanguage === prefs.explanationLanguage) ?? [],
    [allWords, prefs.explanationLanguage],
  )
  const active = useDueCount(words)
  const shell = useWorkspaceShell({
    page: state.status === 'ready' && !intro && !opened ? page : undefined,
    reload,
  })
  const close = () => showProfiles(false)
  const navigate = (tab: HomePage) => {
    setPage(tab)
    window.scrollTo({ top: 0 })
  }
  const book =
    state.status === 'ready'
      ? intro
        ? guideBook(prefs.profile)
        : state.library.books.find((b) => b.id === opened)
      : undefined
  const hasBook = book !== undefined
  const quiet = useReducedMotion()
  const [readerVisible, setReaderVisible] = useState(hasBook)
  useEffect(() => {
    if (hasBook) setReaderVisible(true)
  }, [hasBook])
  const homeInert = hasBook || readerVisible
  const { track, versions } = useTabSwipe(
    window,
    state.status === 'ready' && !book ? page : undefined,
    navigate,
  )
  useBackNavigation(window, intro || Boolean(opened) || page !== 'shelf', () => {
    if (intro) setIntro(false)
    else if (opened) {
      if (!requestReaderBack(window)) leave()
    } else navigate(page === 'vocab' ? 'review' : 'shelf')
  })
  if (state.status === 'loading')
    return (
      <main className="empty" role="status">
        {t('正在打开书架…', 'Opening your bookshelf…')}
      </main>
    )
  if (state.status === 'failed')
    return (
      <main className="empty flex flex-col items-center gap-4" role="alert">
        {t('本地书架打开失败', 'Could not open your bookshelf.')}
        <button type="button" className="secondary" onClick={reload}>
          {t('重试', 'Try again')}
        </button>
      </main>
    )
  const { library } = state
  const exit = () => (intro ? setIntro(false) : leave())
  const openBook = (target: Book) => {
    void touchOpened(target.id)
    showBook(target)
  }
  const profile = prefs.profile
  const currentTab = page === 'vocab' ? 'review' : page
  const readerInitial = quiet ? false : { opacity: 0, scale: 0.97, y: 10 }
  const readerExit = quiet
    ? { opacity: 1, transition: { duration: 0 } }
    : { opacity: 0, scale: 0.97, y: 10, transition: { duration: 0.17, ease: readerEase } }
  const readerTransition = quiet ? { duration: 0 } : { duration: 0.22, ease: readerEase }
  const content = (
    <LazyMotion features={domAnimation}>
      <div className="home" inert={homeInert} aria-hidden={homeInert}>
        <ErrorBoundary recover={() => setPage('shelf')}>
          <main className="tab-viewport">
            <div className="tab-track" ref={track}>
              {destinations.map(([id]) => (
                <div className="tab-page" key={id} inert={id !== currentTab} aria-hidden={id !== currentTab}>
                  <div className="library" key={versions[id]}>
                    {id === 'shelf' ? (
                      <Shelf
                        editShelf={editShelf}
                        restoreClassic={restoreClassic}
                        switchLanguage={() => showProfiles(true)}
                        books={library.books}
                        add={async (file) => openBook(await add(file))}
                        open={openBook}
                        remove={remove}
                        prefs={prefs}
                        change={change}
                      />
                    ) : id === 'settings' ? (
                      <SettingsPage
                        active={currentTab === 'settings'}
                        switchLanguage={() => showProfiles(true)}
                        replay={() => setIntro(true)}
                        prefs={prefs}
                        change={change}
                        familiar={library.familiar}
                        saveFamiliar={saveFamiliar}
                      />
                    ) : (
                      <LearningView
                        navigate={navigate}
                        mode={page === 'vocab' ? 'vocab' : 'review'}
                        automatic={prefs.study[profile].automatic}
                        complete={complete}
                        words={words}
                        onSave={saveWord}
                        onDelete={deleteWord}
                        onSaveBatch={saveWordsBatch}
                        onDeleteBatch={deleteWordsBatch}
                      />
                    )}
                  </div>
                </div>
              ))}
            </div>
          </main>
          <Navigation
            active={currentTab}
            select={(next) => {
              if (next === page) track.current?.querySelector('.tab-page:not([inert])')?.scrollTo({ top: 0 })
              navigate(next)
            }}
            due={active}
          />
        </ErrorBoundary>
      </div>
      <AnimatePresence onExitComplete={() => setReaderVisible(false)}>
        {book && (
          <m.div
            key={intro ? 'intro' : book.id}
            className="reader-overlay"
            initial={readerInitial}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={readerExit}
            transition={readerTransition}
          >
            <ErrorBoundary key={intro ? 'intro' : book.id} recover={exit}>
              <Suspense
                fallback={
                  <main className="empty" role="status">
                    {t('正在加载…', 'Loading…')}
                  </main>
                }
              >
                <ReadingStudyProvider
                  words={words}
                  familiar={library.familiar}
                  save={saveWord}
                  remove={deleteWord}
                  report={report}
                >
                  <Reader
                    key={book.id}
                    book={book}
                    prefs={intro ? { ...prefs, inlineGloss: false, ...workspace.introPrefsPatch } : prefs}
                    change={change}
                    update={intro ? () => {} : update}
                    leave={exit}
                    intro={intro}
                  />
                </ReadingStudyProvider>
              </Suspense>
            </ErrorBoundary>
          </m.div>
        )}
      </AnimatePresence>
      {profilesOpen && (
        <Dialog title={t('语言', 'Languages')} close={close}>
          <LanguageChoices
            value={prefs}
            choose={(pair) => {
              change(pair)
              // Closing the sheet calls history.back(), which can cancel a language reload.
              if (pair.explanationLanguage === prefs.explanationLanguage) close()
            }}
          />
          <p className="mt-4 text-sm text-muted-foreground">
            {t(
              '同一学习语言共用书架和阅读进度。切换解释语言后，可以随时切回查看原来的词条和复习记录。',
              'Your books and reading progress stay with the language you learn. Switch back to see your previous vocabulary and review history.',
            )}
          </p>
        </Dialog>
      )}
      {error && (
        <Dialog title={t('操作失败', 'Action failed')} close={clearError}>
          <p>{error}</p>
        </Dialog>
      )}
    </LazyMotion>
  )
  return (
    <>
      <SharedBooks
        shelf={{ profile, books: library.books, apply: editShelf }}
        paused={shell.pauseSharedBooks}
      />
      <WorkspaceFrame enabled={!intro} change={change}>
        {content}
      </WorkspaceFrame>
    </>
  )
}
