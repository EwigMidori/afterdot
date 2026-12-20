import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { bookMime, requireBookFormat } from '../engine/formats'
import { t } from '../language/pairs'
import { InvalidBook } from '../library/data'
import type { ShelfAccess } from '../library/shelfEdit'

const chunk = 512 * 1024
const pending = z
  .array(
    z.object({
      id: z.string().regex(/^[0-9a-f-]+$/i),
      name: z.string().min(1),
      size: z
        .int()
        .min(0)
        .max(32 * 1024 * 1024),
    }),
  )
  .max(10)
export type SharedBook = z.output<typeof pending>[number]

export async function listShared() {
  return pending.parse(await invoke('shared_list'))
}

async function readShared(
  { id, name, size }: SharedBook,
  profile: ShelfAccess['profile'],
  signal: AbortSignal,
) {
  const format = requireBookFormat(name)
  const parts: Blob[] = []
  for (let offset = 0; offset < size; offset += chunk) {
    signal.throwIfAborted()
    const raw = await invoke<ArrayBuffer | Uint8Array | number[]>('shared_read', { id, profile, offset })
    const bytes = raw instanceof ArrayBuffer ? raw : Uint8Array.from(raw).buffer
    // The native reader returns an empty first block for exact duplicates.
    if (offset === 0 && bytes.byteLength === 0) return
    if (bytes.byteLength !== Math.min(chunk, size - offset)) throw new Error('Incomplete shared file')
    parts.push(new Blob([bytes]))
  }
  return new File(parts, name, { type: bookMime(format) })
}

export async function consume(item: SharedBook, shelf: ShelfAccess, discard: boolean, signal: AbortSignal) {
  signal.throwIfAborted()
  let result = t('已忽略', 'Dismissed')
  if (!discard && item.size > 0) {
    try {
      const file = await readShared(item, shelf.profile, signal)
      if (file) {
        await shelf.apply({ kind: 'upload', file }, signal)
        result = t('已导入', 'Imported')
      } else result = t('书架已有相同文件', 'Already on this shelf')
    } catch (error) {
      signal.throwIfAborted()
      if (!(error instanceof InvalidBook))
        return t('读取或保存失败，请重试', 'Could not read or save. Try again.')
      result = t('书籍损坏或格式有误', 'Damaged or invalid book')
    }
  }
  try {
    await invoke('shared_remove', { id: item.id })
  } catch {
    return t('清理暂存文件失败，请重试', 'Could not remove the temporary copy. Try again.')
  }
  return result
}
