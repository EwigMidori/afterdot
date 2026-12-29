import { useCallback, useEffect, useMemo } from 'react'
import type { Language } from '../../language/courses'
import { t } from '../../language/pairs'
import { type ReadingPatch, updateReading } from '../data'
import { positionWriter } from '../lib/positionWriter'

export function useProgress(
  profile: Language,
  opened: string,
  publish: (id: string, patch: ReadingPatch) => void,
  report: (error: string) => void,
) {
  const writer = useMemo(
    () =>
      positionWriter(
        async (patch) => {
          await updateReading(profile, opened, patch)
          if (patch.bookmarks) publish(opened, { bookmarks: patch.bookmarks })
        },
        () =>
          report(
            t(
              '保存阅读位置失败，请检查设备存储空间',
              'Could not save reading position. Check available storage.',
            ),
          ),
      ),
    [profile, opened, report, publish],
  )
  useEffect(() => {
    if (!opened) return
    const checkpoint = () => writer.flush()
    const visibility = () => {
      if (document.hidden) checkpoint()
    }
    window.addEventListener('pagehide', checkpoint)
    window.addEventListener('blur', checkpoint)
    document.addEventListener('visibilitychange', visibility)
    return () => {
      window.removeEventListener('pagehide', checkpoint)
      window.removeEventListener('blur', checkpoint)
      document.removeEventListener('visibilitychange', visibility)
      const position = writer.finish()
      if (position) publish(opened, position)
    }
  }, [opened, publish, writer])

  return useCallback(
    (id: string, patch: ReadingPatch) => {
      if (id !== opened || !opened) return
      const { cfi, progress, lastOpenedAt } = patch
      const stamped = lastOpenedAt !== undefined ? { lastOpenedAt } : {}
      if (cfi !== undefined && progress !== undefined) writer.move({ cfi, progress, ...stamped })
      if (patch.bookmarks) {
        writer.flush({ bookmarks: patch.bookmarks, ...stamped })
      }
    },
    [opened, writer],
  )
}
