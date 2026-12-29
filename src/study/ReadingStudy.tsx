import { createContext, type ReactNode, useCallback, useContext, useMemo, useRef } from 'react'
import { attachHints, type HintPreferences } from '../language/hints'
import type { LevelIndex } from '../language/lib/resources'
import { t } from '../language/pairs'
import { isSentence, type Word } from '../learning/schema'
import { collection } from './collection'

export interface HintSnapshot {
  words: readonly Word[]
  familiar: readonly string[]
  signature: string
}

interface ReadingStudy {
  collection: ReturnType<typeof collection>
  hints: (doc: Document, prefs: HintPreferences, levels: LevelIndex) => ReturnType<typeof attachHints>
  hintSnapshot: HintSnapshot
  familiar: string[]
  studying: string[]
}

interface Props {
  children: ReactNode
  words: Word[]
  familiar: string[]
  save: (word: Word) => Promise<void>
  remove?: (id: string) => Promise<void>
  report: (message: string) => void
}

function buildHintSignature(words: readonly Word[], familiar: readonly string[]) {
  const wordKeys = words.map((word) => {
    const contexts = (word.contexts ?? [])
      .filter((item) => !isSentence(item))
      .map((item) => `${item.term}\0${item.sentence}`)
    return `${word.status}\0${word.lemma ?? ''}\0${word.term}\0${word.sentence}\0${contexts.join('\x01')}`
  })
  return JSON.stringify([wordKeys, familiar])
}

const StudyContext = createContext<ReadingStudy | null>(null)

export function ReadingStudyProvider({ words, familiar, save, remove, report, children }: Props) {
  const hintWords = useMemo(() => words.filter((word) => !isSentence(word)), [words])
  const signature = useMemo(() => buildHintSignature(hintWords, familiar), [hintWords, familiar])
  const hintSnapshot = useMemo<HintSnapshot>(
    () => ({ words: hintWords, familiar, signature }),
    [hintWords, familiar, signature],
  )
  const hintRef = useRef(hintSnapshot)
  const cancelledPendingRef = useRef<Set<string>>(new Set())
  hintRef.current = hintSnapshot
  const hints = useCallback(
    (doc: Document, prefs: HintPreferences, levels: LevelIndex) =>
      attachHints(doc, {
        prefs,
        levels,
        words: hintRef.current.words,
        familiar: hintRef.current.familiar,
      }),
    [],
  )
  const value = useMemo<ReadingStudy>(
    () => ({
      collection: collection(words, {
        save,
        remove,
        report,
        createId: () => crypto.randomUUID(),
        cancelledPending: cancelledPendingRef.current,
      }),
      hints,
      hintSnapshot,
      familiar,
      studying: hintWords.filter((w) => w.status === 'learning').map((w) => w.lemma || w.term),
    }),
    [words, hintWords, hintSnapshot, hints, familiar, save, remove, report],
  )
  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>
}

export function useReadingStudy() {
  const session = useContext(StudyContext)
  if (!session) throw new Error(t('阅读时需要已打开的学习档案', 'Open a study profile to read.'))
  return session
}
