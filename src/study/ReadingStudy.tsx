import { createContext, type ReactNode, useContext, useMemo } from 'react'
import { attachHints, type HintPreferences } from '../language/hints'
import type { LevelIndex } from '../language/lib/resources'
import { t } from '../language/pairs'
import { isSentence, type Word } from '../learning/schema'
import { collection } from './collection'

interface ReadingStudy {
  collection: ReturnType<typeof collection>
  hints: (doc: Document, prefs: HintPreferences, levels: LevelIndex) => ReturnType<typeof attachHints>
  familiar: string[]
  studying: string[]
}

interface Props {
  children: ReactNode
  words: Word[]
  familiar: string[]
  save: (word: Word) => Promise<void>
  report: (message: string) => void
}

const StudyContext = createContext<ReadingStudy | null>(null)

export function ReadingStudyProvider({ words, familiar, save, report, children }: Props) {
  const value = useMemo<ReadingStudy>(
    () => ({
      collection: collection(words, { save, report, createId: () => crypto.randomUUID() }),
      hints: (doc, prefs, levels) => attachHints(doc, { prefs, levels, words, familiar }),
      familiar,
      studying: words.filter((w) => w.status === 'learning' && !isSentence(w)).map((w) => w.lemma || w.term),
    }),
    [words, familiar, save, report],
  )
  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>
}

export function useReadingStudy() {
  const session = useContext(StudyContext)
  if (!session) throw new Error(t('阅读时需要已打开的学习档案', 'Open a study profile to read.'))
  return session
}
