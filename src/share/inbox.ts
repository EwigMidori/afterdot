import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { bookFormat, bookMime, requireBookFormat } from '../engine/formats'
import { languages } from '../language/courses'
import { InvalidBook, importFile } from '../library/data'
import type { ShelfAccess } from '../library/shelfEdit'

const chunk = 512 * 1024
const pending = z
  .array(
    z.object({
      id: z.string().regex(/^[0-9a-f-]+$/i),
      name: z.string().min(1),
      profile: languages.optional(),
      size: z
        .int()
        .min(0)
        .max(32 * 1024 * 1024),
    }),
  )
  .max(10)
export type SharedBook = z.output<typeof pending>[number]

export async function listShared(profile: ShelfAccess['profile'], skip: string[]) {
  return pending.parse(await invoke('shared_list', { profile, skip }))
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

export type Result = 'invalid' | 'saved' | 'duplicate' | 'retry'

export async function consume(item: SharedBook, shelf: ShelfAccess, signal: AbortSignal): Promise<Result> {
  signal.throwIfAborted()
  let result: Result = 'invalid'
  if (item.size > 0 && bookFormat(item.name)) {
    try {
      const profile = item.profile ?? shelf.profile
      const file = await readShared(item, profile, signal)
      signal.throwIfAborted()
      if (file) {
        if (profile === shelf.profile) await shelf.apply({ kind: 'upload', file }, signal)
        else await importFile(file, profile, signal)
        result = 'saved'
      } else result = 'duplicate'
    } catch (error) {
      signal.throwIfAborted()
      if (!(error instanceof InvalidBook)) return 'retry'
    }
  }
  signal.throwIfAborted()
  try {
    await invoke('shared_remove', { id: item.id })
  } catch {
    return 'retry'
  }
  return result
}
