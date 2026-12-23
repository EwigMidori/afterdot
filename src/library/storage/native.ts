import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import type { Language } from '../../language/courses'
import { t } from '../../language/pairs'
import {
  type Book,
  BookFileNotSyncedError,
  type FileChange,
  isBookFileSynced,
  type Library,
  librarySchema,
  type Mutation,
  newLibrary,
  type ReadingPatch,
  validateMutation,
  validateProfile,
} from './model'
import { type Asset, assetSchema, readAsset, stageFiles } from './transfer'

const version = z.object({ revision: z.int().positive() })
const saved = version.extend({ assets: z.record(z.string(), assetSchema) })
interface Snapshot {
  library: Library
  revision: number
  assets: Map<string, Asset>
}

async function snapshot(profile: Language): Promise<Snapshot | null> {
  const raw = await invoke<unknown>('library_load', { profile })
  if (raw === null) return null
  const { revision, assets } = saved.parse(raw)
  const library = librarySchema.parse(raw)
  validateProfile(profile, library)
  const handles = new Map(Object.entries(assets))
  if (library.books.some((book) => !book.sample && isBookFileSynced(book) && !handles.has(book.id)))
    throw new Error(t('书架缺少书籍文件', 'A file is missing from the library.'))
  return { library, revision, assets: handles }
}

interface Entry {
  id: string
  cover?: string
}
function changes<T extends Entry>(previous: T[], next: T[], uploads?: ReadonlyMap<string, Asset>) {
  const put: Array<{ position: number; record: unknown; upload?: string }> = []
  const reorder: Array<[string, number]> = []
  if (previous === next && !uploads?.size) return { put, reorder, remove: [] }
  const before = new Map(previous.map((item, i) => [item.id, { item, i }]))
  for (const [position, item] of next.entries()) {
    const old = before.get(item.id)
    before.delete(item.id)
    if (old?.item === item && !uploads?.has(item.id)) {
      if (position !== old.i) reorder.push([item.id, position])
      continue
    }
    // Covers are immutable during normal reading. Avoid copying them over
    // the bridge every time a page turn changes the CFI or progress.
    const unchanged = old?.item.cover && old.item.cover === item.cover
    const record = unchanged
      ? { ...item, cover: undefined }
      : old?.item.cover && !item.cover
        ? { ...item, cover: null }
        : item
    put.push({ position, record, upload: uploads?.get(item.id)?.token })
  }
  return { put, reorder, remove: [...before.keys()] }
}

function patch(
  profile: Language,
  revision: number,
  next: Library,
  uploads: ReadonlyMap<string, Asset>,
  previous?: Library,
) {
  return {
    profile,
    revision,
    familiar: previous?.familiar === next.familiar ? undefined : next.familiar,
    books: changes(previous?.books ?? [], next.books, uploads),
    words: changes(previous?.words ?? [], next.words),
  }
}

async function createProfile(profile: Language): Promise<Snapshot> {
  const library = newLibrary(profile)
  const assets = new Map<string, Asset>()
  try {
    await invoke('library_write', { request: { kind: 'save', change: patch(profile, 0, library, assets) } })
    return { library, assets, revision: 1 }
  } catch (cause) {
    // Concurrent first launches can both see an absent profile.
    if (cause === 'conflict') {
      const current = await snapshot(profile)
      if (current) return current
    }
    throw new Error(t('新建书架失败', 'Could not create the library.'), { cause })
  }
}

async function currentRevision(profile: Language) {
  const raw = await invoke<unknown>('library_load', { profile })
  return raw === null ? 0 : version.parse(raw).revision
}

class NativeLibrary {
  private readonly cache = new Map<Language, Snapshot>()
  private queue = Promise.resolve()
  private serialize<T>(run: () => Promise<T>) {
    const result = this.queue.then(run)
    // Every failure is delivered to its caller. Subsequent independent reads
    // and writes must be able to proceed after a failed transaction.
    this.queue = result.then(
      () => undefined,
      () => undefined,
    )
    return result
  }
  private async load(profile: Language, refresh = false) {
    const previous = this.cache.get(profile)
    if (!refresh && previous) return previous
    const state = (await snapshot(profile)) ?? (await createProfile(profile))
    this.cache.set(profile, state)
    return state
  }

  read(profile: Language) {
    return this.serialize(async () => (await this.load(profile, true)).library)
  }

  async optionalFile(book: Book, signal?: AbortSignal): Promise<Blob | null> {
    const item = await this.serialize(async () => (await this.load(book.profile)).assets.get(book.id))
    if (!item) return null
    try {
      return await readAsset(book, item, signal)
    } catch (cause) {
      if (cause instanceof BookFileNotSyncedError) {
        this.cache.delete(book.profile)
        return null
      }
      throw cause
    }
  }

  async file(book: Book, signal?: AbortSignal) {
    const blob = await this.optionalFile(book, signal)
    if (!blob) {
      if (!isBookFileSynced(book)) throw new BookFileNotSyncedError()
      throw new Error(t('本地书籍缺失', 'The local book file is missing.'))
    }
    return blob
  }

  fileSizes(profile: Language): Promise<Map<string, number>> {
    return this.serialize(async () => {
      const { assets } = await this.load(profile)
      const sizes = new Map<string, number>()
      for (const [id, asset] of assets) sizes.set(id, asset.bytes)
      return sizes
    })
  }

  updateReading(profile: Language, id: string, patch: ReadingPatch) {
    return this.serialize(async () => {
      await invoke('library_write', { request: { kind: 'reading', profile, id, patch } })
      const cached = this.cache.get(profile)
      if (!cached) return
      const current = cached.library
      const books = current.books.map((book) => (book.id === id ? { ...book, ...patch } : book))
      cached.library = { ...current, books }
    })
  }

  commit(profile: Language, mutate: Mutation, change?: FileChange, signal?: AbortSignal) {
    return this.serialize(async () => {
      const previous = await this.load(profile)
      signal?.throwIfAborted()
      const library = mutate(previous.library)
      validateMutation(profile, previous.library, library, change, new Set(previous.assets.keys()))
      const files = new Map<string, File>()
      if (change?.kind === 'insert') files.set(change.id, change.file)
      try {
        return await stageFiles(
          files,
          async (uploaded) => {
            const diff = patch(profile, previous.revision, library, uploaded, previous.library)
            await invoke('library_write', { request: { kind: 'save', change: diff } })
            const assets = previous.assets
            if (change?.kind === 'remove') assets.delete(change.id)
            for (const [id, ref] of uploaded) assets.set(id, ref)
            this.cache.set(profile, { library, assets, revision: previous.revision + 1 })
            return library
          },
          signal,
        )
      } catch (cause) {
        this.cache.delete(profile)
        throw new Error(
          cause === 'conflict'
            ? t(
                '书架已在其他窗口更新，请重新打开',
                'The library changed in another window. Reopen it and try again.',
              )
            : t('保存书架失败', 'Could not save the library.'),
          { cause },
        )
      }
    })
  }

  replace(libraries: Record<Language, Library>, files: Map<string, File>) {
    return this.serialize(async () => {
      const [en, ja] = await Promise.all([currentRevision('en'), currentRevision('ja')])
      try {
        await stageFiles(files, async (uploads) => {
          await invoke('library_write', {
            request: {
              kind: 'restore',
              en: patch('en', en, libraries.en, uploads),
              ja: patch('ja', ja, libraries.ja, uploads),
            },
          })
        })
      } catch (cause) {
        throw new Error(
          t('恢复失败，请检查备份或设备剩余空间', 'Restore failed. Check the backup and available storage.'),
          { cause },
        )
      } finally {
        this.cache.clear()
      }
    })
  }
}

export const nativeLibrary = new NativeLibrary()
