import { invoke, isTauri } from '@tauri-apps/api/core'
import { z } from 'zod'
import { encodeFilePart } from '../../library/storage/encode'
import { BackupError } from './manifest'

type Saved = 'cancelled' | 'saved' | 'download'
type Progress = (percent: number) => void
type Send = (action: string, args: Record<string, unknown>) => Promise<unknown>

export async function saveToDevice(
  file: Blob,
  send: Send,
  progress: Progress,
  signal: AbortSignal,
): Promise<Saved> {
  const id = z
    .uint32()
    .nullable()
    .parse(await send('backup_start', { total: file.size }))
  if (id === null) return 'cancelled'
  // Keep each Tauri JSON message bounded for Android WebView.
  const block = 288 * 1024
  try {
    for (let offset = 0; offset < file.size; offset += block) {
      signal.throwIfAborted()
      const part = file.slice(offset, offset + block)
      const data = await encodeFilePart(part)
      signal.throwIfAborted()
      await send('backup_chunk', { id, offset, data })
      progress(Math.floor(((offset + part.size) * 100) / file.size))
    }
    signal.throwIfAborted()
  } catch (cause) {
    try {
      await send('backup_abort', { id })
    } catch (cleanup) {
      throw new BackupError('destination', { cause: new AggregateError([cause, cleanup]) })
    }
    throw cause
  }
  await send('backup_finish', { id })
  return 'saved'
}

export async function saveArchive(file: Blob, progress: Progress, signal: AbortSignal): Promise<Saved> {
  signal.throwIfAborted()
  try {
    if (isTauri()) return await saveToDevice(file, invoke, progress, signal)
    const button = document.createElement('a')
    const url = URL.createObjectURL(file)
    try {
      button.href = url
      button.download = `Afterdot-${new Date().toISOString().replaceAll(':', '-')}.zip`
      button.click()
      return 'download'
    } finally {
      window.setTimeout(() => URL.revokeObjectURL(url), 30_000)
    }
  } catch (cause) {
    throw new BackupError('destination', { cause })
  }
}
