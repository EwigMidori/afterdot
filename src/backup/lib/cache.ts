import { openDB } from 'idb'
import { z } from 'zod'
import { studyRecord } from '../../study/records'

export const studyCacheSchema = z.array(studyRecord).max(4096)
export type StudyCache = z.infer<typeof studyCacheSchema>

// Keep imported v1 records intact for later ZIP exports, separately from the active library.
function openCache() {
  return openDB('afterdot-backup-cache', 1, {
    upgrade(db) {
      db.createObjectStore('snapshots')
    },
  })
}

export async function exportStudyCache(): Promise<StudyCache> {
  const db = await openCache()
  try {
    const value: unknown = await db.get('snapshots', 'current')
    return value === undefined ? [] : studyCacheSchema.parse(value)
  } finally {
    db.close()
  }
}

export async function restoreStudyCache(cache: StudyCache): Promise<void> {
  const db = await openCache()
  try {
    await db.put('snapshots', studyCacheSchema.parse(cache), 'current')
  } finally {
    db.close()
  }
}
