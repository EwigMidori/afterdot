import {
  isBookFileSynced,
  type Preferences,
  readFile,
  readLibrary,
  readOptionalFile,
  readReadingActivity,
  replaceLibraries,
  writeReadingActivity,
} from '../../library/data'
import { inspectBook } from '../../library/inspect'
import { packArchive, unpackArchive } from './archive'
import { exportStudyCache, restoreStudyCache } from './cache'
import { BackupError, type Preview, readManifest } from './manifest'
import { restore } from './restore'
import { saveArchive } from './save'

export async function createArchive(prefs: Preferences, signal: AbortSignal) {
  try {
    const [en, ja, cache, readingActivity] = await Promise.all([
      readLibrary('en'),
      readLibrary('ja'),
      exportStudyCache(),
      readReadingActivity(),
    ])
    const libraries = { en, ja }
    const last = localStorage.getItem('last')
    const info = readManifest({
      format: 'Afterdot',
      version: 2,
      createdAt: new Date().toISOString(),
      preferences: prefs,
      libraries,
      cache,
      ...(readingActivity.length ? { readingActivity } : {}),
      last: libraries[prefs.profile].books.some((book) => book.id === last) ? last : null,
    })
    return await packArchive(info, (book) =>
      isBookFileSynced(book) ? readFile(book, signal) : readOptionalFile(book, signal),
    )
  } catch (cause) {
    if (cause instanceof BackupError) throw cause
    throw new BackupError('source', { cause })
  }
}

export async function exportBackup(
  prefs: Preferences,
  progress: (percent: number) => void,
  signal: AbortSignal,
) {
  const archive = await createArchive(prefs, signal)
  return saveArchive(archive, progress, signal)
}

export function reviewBackup(file: File, signal: AbortSignal) {
  return unpackArchive(file, (book) => {
    signal.throwIfAborted()
    return inspectBook(book, { cover: false })
  })
}

export function restoreBackup(preview: Preview, prefs: Preferences) {
  // Restoring another device's preferences must preserve a local pause.
  const preferences = { ...preview.info.preferences, online: prefs.online && preview.info.preferences.online }
  return restore(
    { ...preview, info: { ...preview.info, preferences } },
    {
      storage: window.localStorage,
      readCache: exportStudyCache,
      writeCache: restoreStudyCache,
      readActivity: readReadingActivity,
      writeActivity: writeReadingActivity,
      replace: replaceLibraries,
    },
  )
}
