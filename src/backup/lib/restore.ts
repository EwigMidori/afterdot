import type { ReadingActivity, replaceLibraries } from '../../library/data'
import type { StudyCache } from './cache'
import { BackupError, type Preview } from './manifest'

interface Destination {
  storage: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  readCache: () => Promise<StudyCache>
  writeCache: (values: StudyCache) => Promise<void>
  readActivity?: () => Promise<ReadingActivity>
  writeActivity?: (values: ReadingActivity) => Promise<void>
  replace: typeof replaceLibraries
}

// Library replacement is the last fallible step. A failure in another store
// cannot leave the old books deleted while settings or cache are rolled back.
export async function restore(preview: Preview, destination: Destination) {
  const { storage, readCache, writeCache, readActivity, writeActivity, replace } = destination
  const { info, files } = preview
  const undo: Array<() => void | Promise<void>> = []
  const edit = (key: string, value: string | null) => {
    if (value === null) storage.removeItem(key)
    else storage.setItem(key, value)
  }
  const save = (key: string, value: string | null) => {
    const previous = storage.getItem(key)
    edit(key, value)
    undo.push(() => edit(key, previous))
  }
  try {
    const previous = await readCache()
    await writeCache(info.cache)
    undo.push(() => writeCache(previous))
    if (readActivity && writeActivity) {
      const previousActivity = await readActivity()
      await writeActivity(info.readingActivity ?? [])
      undo.push(() => writeActivity(previousActivity))
    }
    save('prefs', JSON.stringify(info.preferences))
    save('last', info.last)
    await replace(info.libraries, files)
  } catch (cause) {
    const errors: unknown[] = []
    for (const rollback of undo.reverse()) {
      try {
        await rollback()
      } catch (problem) {
        errors.push(problem)
      }
    }
    if (errors.length) throw new BackupError('rollback', { cause: new AggregateError([cause, ...errors]) })
    throw new BackupError('restore', { cause })
  }
}
