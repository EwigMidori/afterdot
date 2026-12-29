import { useCallback, useEffect, useState } from 'react'
import { t } from '../language/pairs'
import { upsertWord, type Word } from '../learning/word'
import {
  type Book,
  commitLibrary,
  importFile,
  type Library,
  type Preferences,
  type ReadingPatch,
  readLibrary,
  updateReading,
} from './data'
import { useProgress } from './hooks/useProgress'
import { applyShelfChange, type ShelfAccess } from './shelfEdit'
import { guideBook } from './storage/model'

type LibraryState = { status: 'loading' } | { status: 'failed' } | { status: 'ready'; library: Library }

// The parent keys this component by profile. A late result can never open a
// previous profile’s book or replace the current profile's queue.
export function useLibrary(profile: Preferences['profile'], opened: string) {
  const [state, setState] = useState<LibraryState>({ status: 'loading' })
  const [error, setError] = useState('')
  const { status } = state
  useEffect(() => {
    if (status !== 'loading') return
    const attempt = new AbortController()
    const { signal } = attempt
    void readLibrary(profile)
      .then((library) => {
        if (!signal.aborted) setState({ status: 'ready', library })
      })
      .catch(() => {
        if (!signal.aborted) setState({ status: 'failed' })
      })
    return () => attempt.abort()
  }, [profile, status])
  function commit(mutate: (prev: Library) => Library, removeId?: string) {
    void commitLibrary(profile, mutate, removeId ? { kind: 'remove', id: removeId } : undefined)
      .then((library) => setState({ status: 'ready', library }))
      .catch(() => setError(t('保存失败，请检查设备存储空间', 'Could not save. Check available storage.')))
  }
  const publish = useCallback((id: string, patch: ReadingPatch) => {
    setState((previous) => {
      if (previous.status !== 'ready') return previous
      const { library } = previous
      const books = library.books.map((book) => (book.id === id ? { ...book, ...patch } : book))
      return { status: 'ready', library: { ...library, books } }
    })
  }, [])
  const applyProgress = useProgress(profile, opened, publish, setError)
  const update = useCallback(
    (id: string, patch: ReadingPatch) => {
      applyProgress(id, { ...patch, lastOpenedAt: Date.now() })
    },
    [applyProgress],
  )
  const saveWord = useCallback(
    async (word: Word) => {
      const library = await commitLibrary(profile, (prev) => ({
        ...prev,
        words: upsertWord(prev.words, word),
      }))
      setState((previous) =>
        previous.status === 'ready'
          ? { status: 'ready', library: { ...previous.library, words: library.words } }
          : previous,
      )
    },
    [profile],
  )
  const saveWordsBatch = useCallback(
    async (batch: Word[]) => {
      if (batch.length === 0) return
      const library = await commitLibrary(profile, (prev) => ({
        ...prev,
        words: batch.reduce((words, word) => upsertWord(words, word), prev.words),
      }))
      setState((previous) =>
        previous.status === 'ready'
          ? { status: 'ready', library: { ...previous.library, words: library.words } }
          : previous,
      )
    },
    [profile],
  )
  const deleteWordsBatch = useCallback(
    async (ids: string[]) => {
      if (ids.length === 0) return
      const removed = new Set(ids)
      const library = await commitLibrary(profile, (prev) => ({
        ...prev,
        words: prev.words.filter((word) => !removed.has(word.id)),
      }))
      setState((previous) =>
        previous.status === 'ready'
          ? { status: 'ready', library: { ...previous.library, words: library.words } }
          : previous,
      )
    },
    [profile],
  )
  const touchOpened = useCallback(
    async (id: string) => {
      const lastOpenedAt = Date.now()
      setState((previous) => {
        if (previous.status !== 'ready') return previous
        if (!previous.library.books.some((book) => book.id === id)) return previous
        return {
          status: 'ready',
          library: {
            ...previous.library,
            books: previous.library.books.map((book) => (book.id === id ? { ...book, lastOpenedAt } : book)),
          },
        }
      })
      try {
        await updateReading(profile, id, { lastOpenedAt })
      } catch {
        setError(
          t(
            '保存阅读位置失败，请检查设备存储空间',
            'Could not save reading position. Check available storage.',
          ),
        )
      }
    },
    [profile],
  )
  const saveFamiliar = useCallback(
    async (familiar: string[]) => {
      const library = await commitLibrary(profile, (prev) => ({ ...prev, familiar }))
      setState((previous) =>
        previous.status === 'ready'
          ? { status: 'ready', library: { ...previous.library, familiar: library.familiar } }
          : previous,
      )
    },
    [profile],
  )
  async function deleteWord(id: string) {
    const { words } = await commitLibrary(profile, (prev) => ({
      ...prev,
      words: prev.words.filter((w) => w.id !== id),
    }))
    setState((previous) =>
      previous.status === 'ready' ? { status: 'ready', library: { ...previous.library, words } } : previous,
    )
  }
  function remove(item: Book) {
    commit(
      (prev) => ({ ...prev, books: prev.books.filter((book) => book.id !== item.id) }),
      item.sample ? undefined : item.id,
    )
  }
  async function add(file: File) {
    const { book, library } = await importFile(file, profile)
    setState({ status: 'ready', library })
    return book
  }
  function restoreClassic() {
    commit((prev) => (prev.books.length ? prev : { ...prev, books: [guideBook(profile)] }))
  }
  const editShelf: ShelfAccess['apply'] = async (change, signal) => {
    if (state.status !== 'ready') throw new Error(t('书架尚未就绪', 'Library is not ready.'))
    const library = await applyShelfChange(profile, state.library.books, change, signal)
    setState({ status: 'ready', library })
  }
  return {
    editShelf,
    state,
    error,
    update,
    touchOpened,
    saveWord,
    saveWordsBatch,
    saveFamiliar,
    report: setError,
    deleteWord,
    deleteWordsBatch,
    remove,
    restoreClassic,
    add,
    clearError: () => setError(''),
    reload: () => setState({ status: 'loading' }),
  }
}
