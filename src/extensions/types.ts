import type { ReactNode } from 'react'
import type { Entry } from '../language/lib/resources'
import type { CompleteWord, WordWriter } from '../learning/actions'
import type { Word } from '../learning/word'
import type { Preferences } from '../library/data'
import type { Lookup } from '../selection'
import type { PendingMeaning } from '../study/collection'
import type { StudyPair } from '../study/records'

export interface GuideCopy {
  wordDescription: string
  sentenceTitle: string
  sentenceDescription: string
  phraseTouchDescription: string
  phraseMouseDescription: string
}

export interface ReadingCopy {
  inlineGlossDetail: (prefs: Preferences) => string
  guide: () => GuideCopy
  selectionSentenceLabel: () => string
  sentenceLookupLabel: (hasTranslation: boolean) => string
  completeDescription: () => string
}

export interface WorkspacePrefsState {
  prefs: Preferences
  change: (patch: Partial<Preferences>) => void
  complete?: CompleteWord
  introPrefsPatch?: Partial<Preferences>
}

export interface WorkspaceShellState {
  pauseSharedBooks: boolean
}

export interface ShelfRefreshState {
  active: boolean
  status: 'idle' | 'working' | 'error'
  percent?: number
  label?: string
  pullLabel?: string
  releaseLabel?: string
  message?: string
  trigger: () => void
  openStatus?: () => void
  panel?: ReactNode
}

export interface ReaderPanelState {
  blocked: boolean
  openPanel?: (panel: string) => void
  resume?: () => void
  panel: ReactNode
}

export interface LookupExtensionInput {
  prefs: Preferences
  lookup: Lookup
  visible: boolean
  line: boolean
  hasLocalEntry: boolean
  hasLocalMeaning: boolean
  localData: Entry | null | undefined
  localError: unknown
  localFetching: boolean
  sampleSource?: string
  openPanel?: (panel: string) => void
  resume?: () => void
  chapter?: Document
}

export interface LookupExtensionState {
  translation?: string
  pairs?: StudyPair[]
  lemma?: string
  reading?: string
  meaning?: string
  reference?: string
  headerAction?: ReactNode
  loading: boolean
  follow?: PendingMeaning
  sentenceStatus: ReactNode
  hideCapture: boolean
  grammar?: ReactNode
  wordStatus: ReactNode
}

export interface VocabularyToolsInput {
  words: Word[]
  pendingWords: Word[]
  active: string
  drafts: ReadonlyMap<string, string>
  complete?: CompleteWord
  onSave: WordWriter
}

export interface VocabularyToolsState {
  toolbar: ReactNode
  exclude: (id: string) => void
  completeWord?: (word: Word) => void
  busy: boolean
}
