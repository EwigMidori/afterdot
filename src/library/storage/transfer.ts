import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { bookMime } from '../../engine/formats'
import { t } from '../../language/pairs'
import { encodeFilePart } from './encode'
import { type Book, BookFileNotSyncedError, checkFile, maxFileSize } from './model'

// The Android IPC bridge serializes JS byte arrays as JSON numbers. Use
// 768 KiB chunks (1 MiB as base64) for uploads, raw IPC responses on read.
const block = 768 * 1024
export const assetSchema = z.object({
  token: z.uuid(),
  bytes: z.int().positive().max(maxFileSize),
})
export type Asset = z.infer<typeof assetSchema>

export async function stageFiles<T>(
  files: ReadonlyMap<string, Blob>,
  publish: (uploads: Map<string, Asset>) => Promise<T>,
  signal?: AbortSignal,
) {
  const staged = new Map<string, Asset>()
  try {
    for (const [id, file] of files) {
      checkFile(file)
      const token = crypto.randomUUID()
      staged.set(id, { bytes: file.size, token })
      for (let offset = 0; offset < file.size; offset += block) {
        signal?.throwIfAborted()
        const body = await encodeFilePart(file.slice(offset, offset + block))
        signal?.throwIfAborted()
        await invoke('library_stage', { part: { token, bytes: file.size, offset, body } })
      }
    }
    signal?.throwIfAborted()
    return await publish(staged)
  } catch (cause) {
    if (staged.size) {
      try {
        await invoke('library_discard', { tokens: Array.from(staged.values(), (asset) => asset.token) })
      } catch (discard) {
        throw new AggregateError(
          [cause, discard],
          t('导入中断，暂存文件将自动清理', 'Import stopped. Temporary files will be removed automatically.'),
        )
      }
    }
    throw cause
  }
}

const binary = z.union([
  z.instanceof(ArrayBuffer),
  z.array(z.int().min(0).max(255)).transform((data) => Uint8Array.from(data).buffer),
])
export async function readAsset(book: Book, asset: Asset, signal?: AbortSignal) {
  const chunks: BlobPart[] = []
  for (let offset = 0; offset < asset.bytes; offset += block) {
    signal?.throwIfAborted()
    let raw: unknown
    try {
      raw = await invoke<unknown>('library_file', {
        profile: book.profile,
        id: book.id,
        token: asset.token,
        offset,
      })
    } catch (cause) {
      if (cause === 'file_not_synced') throw new BookFileNotSyncedError({ cause })
      throw cause
    }
    const bytes = binary.parse(raw)
    if (bytes.byteLength !== Math.min(asset.bytes - offset, block))
      throw new Error(t('书籍数据不完整', 'Book data is incomplete.'))
    // Release each JS ArrayBuffer after wrapping it. Large Android books would
    // otherwise keep the whole file on the JS heap while constructing its Blob.
    chunks.push(new Blob([bytes]))
  }
  return new Blob(chunks, { type: bookMime(book.format) })
}
