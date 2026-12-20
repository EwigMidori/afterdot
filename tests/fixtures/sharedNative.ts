import type { Page } from '@playwright/test'
import type { Language } from '../../src/language/courses'
import type { Book } from '../../src/library/data'

export interface SharedFile {
  id: string
  name: string
  body: string
  profile?: Language
  invalid?: boolean
  failOnce?: boolean
  hold?: boolean
}

interface Asset {
  token: string
  bytes: number
}

interface Library {
  books: Book[]
  words: unknown[]
  familiar: string[]
  revision: number
  assets: Record<string, Asset>
}

interface NativeState {
  pending: SharedFile[]
  libraries: Record<Language, Library>
  files: Record<string, string>
  staged: Record<string, string>
  reads: Array<{ id: string; profile: Language }>
}

interface LibraryChange {
  profile: Language
  revision: number
  books: { put: Array<{ record: Book; upload?: string; position: number }>; remove: string[] }
}

interface NativeParams {
  profile: Language
  id: string
  offset: number
  token: string
  tokens: string[]
  skip?: string[]
  part: { token: string; bytes: number; offset: number; body: string }
  request: { kind: 'save'; change: LibraryChange } | { kind: 'reading'; profile: Language; id: string; patch: Partial<Book> }
}

// Emulate the native file inbox and transaction boundary, including real bytes
// and committed records. A reload must load the records stored by library_write.
export async function installSharedNative(page: Page, pending: SharedFile[], profile?: Language) {
  await page.addInitScript(({ pending, profile }) => {
    if (window !== window.top) return
    const key = 'test-share-native'
    const empty = (): Library => ({ books: [], words: [], familiar: [], revision: 1, assets: {} })
    const stored = localStorage.getItem(key)
    const state: NativeState = stored ? JSON.parse(stored) : {
      pending, libraries: { en: empty(), ja: empty() }, files: {}, staged: {}, reads: [],
    }
    const persist = () => localStorage.setItem(key, JSON.stringify(state))
    if (!stored && profile) localStorage.setItem('prefs', JSON.stringify({ profile }))
    persist()
    const item = (id: string) => {
      const file = state.pending.find((entry) => entry.id === id)
      if (!file) throw new Error('Missing shared file')
      return file
    }
    const encode = (body: string) => btoa(String.fromCharCode(...new TextEncoder().encode(body)))
    const decode = (body: string) => Uint8Array.from(atob(body), (char) => char.charCodeAt(0)).buffer
    const invoke = async (command: string, params: NativeParams) => {
      if (command === 'shared_list') {
        for (const file of state.pending) file.profile ??= params?.profile
        persist()
        return state.pending.filter((file) => !params?.skip?.includes(file.id)).slice(0, 10).map((file) => ({
          id: file.id, name: file.name, size: file.invalid ? 0 : new TextEncoder().encode(file.body).length, profile: file.profile,
        }))
      }
      if (command === 'shared_read') {
        const file = item(params.id)
        if (file.profile && file.profile !== params.profile) throw new Error('Wrong destination')
        state.reads.push({ id: file.id, profile: params.profile })
        if (file.failOnce) {
          file.failOnce = false
          persist()
          throw new Error('Temporary read failure')
        }
        persist()
        if (file.hold) {
          await new Promise<void>((resolve) => window.addEventListener('test-release-share', () => resolve(), { once: true }))
          file.hold = false
          persist()
        }
        const body = encode(file.body)
        const library = state.libraries[params.profile]
        if (Object.values(library.assets).some(({ token }) => state.files[token] === body)) return new ArrayBuffer(0)
        return decode(body).slice(params.offset, params.offset + 512 * 1024)
      }
      if (command === 'shared_remove') {
        state.pending = state.pending.filter((file) => file.id !== params.id)
        persist()
        return
      }
      if (command === 'library_load') return structuredClone(state.libraries[params.profile])
      if (command === 'library_stage') {
        const { token, bytes, offset, body } = params.part
        if (offset !== 0 || decode(body).byteLength !== bytes) throw new Error('Bad staging data')
        state.staged[token] = body
        persist()
        return
      }
      if (command === 'library_discard') {
        for (const token of params.tokens) delete state.staged[token]
        persist()
        return
      }
      if (command === 'library_file') {
        const library = state.libraries[params.profile]
        if (library.assets[params.id]?.token !== params.token) throw new Error('Unknown file')
        return decode(state.files[params.token]).slice(params.offset, params.offset + 768 * 1024)
      }
      if (command === 'library_write') {
        const request = params.request
        if (request.kind === 'reading') {
          const library = state.libraries[request.profile]
          const book = library.books.find(({ id }) => id === request.id)
          if (!book) throw new Error('Unknown reading position')
          Object.assign(book, request.patch)
          persist()
          return
        }
        const { profile, revision, books } = request.change
        const library = state.libraries[profile]
        if (library.revision !== revision) throw new Error('conflict')
        for (const id of books.remove) {
          library.books = library.books.filter((book) => book.id !== id)
          delete library.assets[id]
        }
        for (const { record, upload, position } of books.put) {
          const previous = library.books.find(({ id }) => id === record.id)
          if (record.profile !== profile) throw new Error('Wrong book profile')
          if (upload) {
            const body = state.staged[upload]
            if (!body) throw new Error('Missing staged bytes')
            state.files[upload] = body
            library.assets[record.id] = { token: upload, bytes: decode(body).byteLength }
            delete state.staged[upload]
          }
          library.books = library.books.filter(({ id }) => id !== record.id)
          library.books.splice(position, 0, { ...previous, ...record })
        }
        library.revision++
        persist()
        return
      }
      throw new Error(`Unexpected native command: ${command}`)
    }
    window.addEventListener('test-share', (event) => {
      if (!(event instanceof CustomEvent)) return
      const files: SharedFile[] = event.detail
      state.pending.push(...files)
      persist()
      window.dispatchEvent(new Event('shared-books'))
    })
    Object.assign(window, { isTauri: true, __TAURI_INTERNALS__: { invoke } })
  }, { pending, profile })
}

export function share(page: Page, files: SharedFile[]) {
  return page.evaluate((files) => window.dispatchEvent(new CustomEvent('test-share', { detail: files })), files)
}

export function nativeState(page: Page): Promise<NativeState> {
  return page.evaluate(() => JSON.parse(localStorage.getItem('test-share-native') ?? '{}'))
}
