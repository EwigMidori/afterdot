import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import type { Language } from '../../language/courses'
import { t } from '../../language/pairs'

import type { ReadingFace, StoredFace } from './catalog'
import { downloadNoto, FontError, installFont } from './fontStorage'

import { fontKey } from './useReadingFont'

const errors = {
  network: t('下载失败，请重试或从本地导入。', 'Download failed. Try again or import a local font.'),
  invalid: t('字体无法打开，请选择有效的 TTF、OTF 或 WOFF 字体。', 'Choose a valid TTF, OTF or WOFF font.'),
  size: t('请选择 32 MB 以内的字体。', 'Choose a font up to 32 MB.'),
  storage: t('无法保存字体，请检查设备存储空间。', 'Couldn’t save the font. Check your device storage.'),
} satisfies Record<FontError['code'], string>

export function useFontInstall(profile: Language, select: (face: ReadingFace) => void) {
  const client = useQueryClient()
  const task = useRef<AbortController | null>(null)
  const [pending, setPending] = useState<StoredFace>()
  const [error, setError] = useState<string>()
  const latest = useRef(select)
  useEffect(() => {
    latest.current = select
  }, [select])
  useEffect(() => () => task.current?.abort(), [])
  const stop = () => {
    task.current?.abort()
    task.current = null
    setPending(undefined)
    setError(undefined)
  }
  const save = async (target: StoredFace, file?: File) => {
    stop()
    const controller = new AbortController()
    const { signal } = controller
    task.current = controller
    setPending(target)
    const timeout = window.setTimeout(() => {
      if (controller.signal.aborted) return
      controller.abort()
      setPending(undefined)
      setError(t('加载超时，请重试。', 'Loading timed out. Try again.'))
    }, 60_000)
    try {
      const blob = file ?? (await downloadNoto(signal))
      await installFont(window.caches, profile, target, blob, signal)
      signal.throwIfAborted()
      client.setQueryData(fontKey(profile, target), blob)
      if (!signal.aborted) latest.current(target)
    } catch (cause) {
      if (!signal.aborted) setError(errors[cause instanceof FontError ? cause.code : 'storage'])
    } finally {
      window.clearTimeout(timeout)
      if (task.current === controller) {
        task.current = null
        setPending(undefined)
      }
    }
  }

  return { stop, save, pending, error }
}
