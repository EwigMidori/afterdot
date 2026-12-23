import { useQueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { dictionaryQuery } from '../language/lib/resources'
import { t } from '../language/pairs'
import type { Preferences } from '../library/data'
import type { HomePage } from '../shell/destinations'
import type {
  LookupExtensionInput,
  LookupExtensionState,
  ReaderPanelState,
  ReadingCopy,
  ShelfRefreshState,
  VocabularyToolsInput,
  VocabularyToolsState,
  WorkspacePrefsState,
  WorkspaceShellState,
} from './types'

export const readingCopy: ReadingCopy = {
  inlineGlossDetail: () =>
    t(
      '显示本地词典和样章中的简短释义',
      'Show short definitions from the offline dictionary and sample books',
    ),
  guide: () => ({
    wordDescription: t(
      '点一个词，查看本地释义。点加号，连同原句一起收藏。',
      'Tap a word to see its definition. Tap + to save it with the sentence.',
    ),
    sentenceTitle: t('双击查看整句', 'Double-tap a sentence'),
    sentenceDescription: t(
      '双击正文或点句末标点，摘录整句。部分样章附有翻译和语法解析。',
      'Double-tap text or tap the final punctuation to save a sentence. Some samples include translations and grammar notes.',
    ),
    phraseTouchDescription: t(
      '长按后拖动两端，选好后点摘录。跨页时用选文条上的箭头继续。',
      'Drag the handles to select text, then tap Excerpt. Use the arrows to continue across pages.',
    ),
    phraseMouseDescription: t(
      '选好后点摘录。跨页时用选文条上的箭头继续。',
      'Select text and click Excerpt. Use the arrows to continue across pages.',
    ),
  }),
  selectionSentenceLabel: () => t('摘录', 'Excerpt'),
  sentenceLookupLabel: (hasTranslation) => (hasTranslation ? t('句译', 'Translation') : t('摘录', 'Excerpt')),
  completeDescription: () => '',
}

export function WorkspaceFrame({
  children,
}: {
  enabled: boolean
  change: (patch: Partial<Preferences>) => void
  children: ReactNode
}) {
  return children
}

export function useWorkspacePrefs(
  prefs: Preferences,
  change: (patch: Partial<Preferences>) => void,
): WorkspacePrefsState {
  return { prefs, change }
}

export function useWorkspaceShell(_params: {
  page: HomePage | undefined
  reload: () => void
}): WorkspaceShellState {
  return { pauseSharedBooks: false }
}

export function useShelfRefresh(_params: {
  prefs: Preferences
  change: (patch: Partial<Preferences>) => void
}): ShelfRefreshState | null {
  return null
}

export function useReaderPanel(_params: {
  prefs: Preferences
  change: (patch: Partial<Preferences>) => void
  intro: boolean
}): ReaderPanelState {
  return { blocked: false, panel: null }
}

export function useLookupExtension({
  prefs,
  lookup,
  line,
  hasLocalMeaning,
  localFetching,
}: LookupExtensionInput): LookupExtensionState {
  const client = useQueryClient()
  const follow =
    !line && localFetching && !hasLocalMeaning
      ? async () => {
          const entry = await client.fetchQuery(dictionaryQuery(client, prefs.profile, lookup.text))
          if (entry) return { gloss: entry.senses[0], lemma: entry.lemma, pronunciation: entry.pronunciation }
        }
      : undefined
  return {
    loading: false,
    follow,
    sentenceStatus: null,
    hideCapture: false,
    wordStatus: null,
  }
}

export function useVocabularyTools(_input: VocabularyToolsInput): VocabularyToolsState {
  return {
    toolbar: null,
    exclude: () => {},
    busy: false,
  }
}
