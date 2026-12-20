import { Check } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import type { SettingsProps } from './appearance/Appearance'
import { Dialog } from './components/ui/Dialog'
import { ErrorBoundary } from './components/ui/ErrorBoundary'
import { courses, languages, studySettings } from './language/courses'
import { useDueCount } from './learning/hooks/useDueCount'
import { LearningView } from './learning/LearningView'
import { Shelf } from './library/Shelf'
import { guideBook } from './library/storage/model'
import { useLibrary } from './library/useLibrary'
import { profiles, Welcome } from './onboarding/Welcome'
import { SettingsPage } from './settings/SettingsPage'
import { requestReaderBack } from './shell/back'
import { destinations, type HomePage } from './shell/destinations'
import { Navigation } from './shell/Navigation'
import { useBackNavigation } from './shell/useBackNavigation'
import { useBookNavigation, usePreferences } from './shell/useSession'
import { useTabSwipe } from './shell/useTabSwipe'
import { ReadingStudyProvider } from './study/ReadingStudy'
import './shell/shell.css'

const Reader = lazy(async () => ({ default: (await import('./reader/Reader')).Reader }))

export function App() {
  const { prefs, change, theme } = usePreferences(window.localStorage, document)
  const [intro, setIntro] = useState(false)
  if (!prefs)
    return (
      <Welcome
        dark={theme === 'dark'}
        start={(profile, level, skip) => {
          setIntro(!skip)
          change({ profile, study: studySettings.parse({ [profile]: { level } }) })
        }}
      />
    )
  return <Workspace key={prefs.profile} prefs={prefs} change={change} intro={intro} setIntro={setIntro} />
}

function Workspace({
  prefs,
  change,
  intro,
  setIntro,
}: SettingsProps & { intro: boolean; setIntro: (open: boolean) => void }) {
  const [page, setPage] = useState<HomePage>('shelf')
  const [profilesOpen, showProfiles] = useState(false)
  const { opened, open, leave } = useBookNavigation(window)
  const {
    state,
    error,
    clearError,
    update,
    add,
    remove,
    restoreClassic,
    editShelf,
    saveWord,
    deleteWord,
    reload,
    saveFamiliar,
    report,
  } = useLibrary(prefs.profile, opened)
  const active = useDueCount(state.status === 'ready' ? state.library.words : undefined)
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
        正在打开书架…
      </main>
    )
  if (state.status === 'failed')
    return (
      <main className="empty flex flex-col items-center gap-4" role="alert">
        本地书架打开失败
        <button type="button" className="secondary" onClick={reload}>
          重试
        </button>
      </main>
    )
  const { library } = state
  const exit = () => (intro ? setIntro(false) : leave())
  const profile = prefs.profile
  const currentTab = page === 'vocab' ? 'review' : page
  return (
    <ErrorBoundary
      key={intro ? 'intro' : opened || 'home'}
      recover={() => (book ? exit() : setPage('shelf'))}
    >
      <Suspense
        fallback={
          <main className="empty" role="status">
            正在加载…
          </main>
        }
      >
        {book ? (
          <ReadingStudyProvider
            words={library.words}
            familiar={library.familiar}
            save={saveWord}
            report={report}
          >
            <Reader
              key={book.id}
              book={book}
              prefs={intro ? { ...prefs, inlineGloss: false } : prefs}
              change={change}
              update={intro ? () => {} : update}
              leave={exit}
              intro={intro}
            />
          </ReadingStudyProvider>
        ) : (
          <div className="home">
            <main className="tab-viewport">
              <div className="tab-track" ref={track}>
                {destinations.map(([id]) => (
                  <div
                    className="tab-page"
                    key={id}
                    inert={id !== currentTab}
                    aria-hidden={id !== currentTab}
                  >
                    <div className="library" key={versions[id]}>
                      {id === 'shelf' ? (
                        <Shelf
                          editShelf={editShelf}
                          restoreClassic={restoreClassic}
                          switchLanguage={() => showProfiles(true)}
                          books={library.books}
                          add={async (file) => open(await add(file))}
                          open={open}
                          remove={remove}
                          prefs={prefs}
                          change={change}
                        />
                      ) : id === 'settings' ? (
                        <SettingsPage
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
                          words={library.words}
                          onSave={saveWord}
                          onDelete={deleteWord}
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
                if (next === page)
                  track.current?.querySelector('.tab-page:not([inert])')?.scrollTo({ top: 0 })
                navigate(next)
              }}
              due={active}
            />
          </div>
        )}
        {profilesOpen && (
          <Dialog title="学习语言" close={close}>
            <div className="profiles">
              {languages.options.map((id) => (
                <button
                  type="button"
                  key={id}
                  onClick={() => {
                    change({ profile: id })
                    close()
                  }}
                >
                  {profiles[id]}
                  <span>{courses[id].localName}</span>
                  {profile === id && <Check className="choice-check" />}
                </button>
              ))}
            </div>
          </Dialog>
        )}

        {error && (
          <Dialog title="操作失败" close={clearError}>
            <p>{error}</p>
          </Dialog>
        )}
      </Suspense>
    </ErrorBoundary>
  )
}
