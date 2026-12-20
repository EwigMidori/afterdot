import { type DBSchema, type IDBPTransaction, openDB } from 'idb'
import { type Language, languages } from '../../language/courses'
import {
  type Book,
  bookmarksSchema,
  type FileChange,
  type Library,
  librarySchema,
  type Mutation,
  newLibrary,
  positionSchema,
  type ReadingPatch,
  validateMutation,
  validateProfile,
} from './model'

type Address = [Language, string]
type BookInfo = Omit<Book, 'progress' | 'cfi' | 'bookmarks'>
interface BrowserDatabase extends DBSchema {
  shelves: { key: Language; value: BookInfo[] }
  study: { key: Language; value: Pick<Library, 'words' | 'familiar'> }
  files: { key: Address; value: Blob }
  positions: { key: Address; value: Pick<Book, 'progress' | 'cfi'> }
  bookmarks: { key: Address; value: Book['bookmarks'] }
}
type Store = 'shelves' | 'study' | 'files' | 'positions' | 'bookmarks'
const stores: Store[] = ['shelves', 'study', 'files', 'positions', 'bookmarks']
type Transaction = IDBPTransaction<BrowserDatabase, Store[], 'readwrite'>

function connect() {
  return openDB<BrowserDatabase>('afterdot-library', 1, {
    upgrade(store) {
      for (const name of stores) store.createObjectStore(name)
    },
  })
}

async function transaction<T>(action: (tx: Transaction) => Promise<T>, scope = stores): Promise<T> {
  const db = await connect()
  try {
    const tx = db.transaction(scope, 'readwrite')
    try {
      const output = await action(tx)
      await tx.done
      return output
    } catch (error) {
      try {
        tx.abort()
      } catch (abort) {
        if (!(abort instanceof DOMException && abort.name === 'InvalidStateError'))
          throw new AggregateError([error, abort], '无法回滚书架更改')
      } finally {
        await Promise.allSettled([tx.done])
      }
      throw error
    }
  } finally {
    db.close()
  }
}

async function persist(tx: Transaction, profile: Language, library: Library, previous?: Library) {
  if (previous?.words !== library.words || previous.familiar !== library.familiar) {
    await tx.objectStore('study').put({ words: library.words, familiar: library.familiar }, profile)
  }
  if (previous?.books === library.books) return
  const remaining = new Map(previous?.books.map((book) => [book.id, book]))
  const metadata: BookInfo[] = []
  for (const { progress, cfi, bookmarks, ...book } of library.books) {
    const key: Address = [profile, book.id]
    const old = remaining.get(book.id)
    remaining.delete(book.id)
    if (old?.progress !== progress || old.cfi !== cfi)
      await tx.objectStore('positions').put({ progress, cfi }, key)
    if (old?.bookmarks !== bookmarks) await tx.objectStore('bookmarks').put(bookmarks, key)
    metadata.push(book)
  }
  for (const book of remaining.values()) {
    const key: Address = [profile, book.id]
    await tx.objectStore('bookmarks').delete(key)
    await tx.objectStore('positions').delete(key)
  }
  await tx.objectStore('shelves').put(metadata, profile)
}

async function assemble(tx: Transaction, profile: Language) {
  const entries = await tx.objectStore('shelves').get(profile)
  if (!entries) {
    const initial = newLibrary(profile)
    await persist(tx, profile, initial)
    return initial
  }
  const books = await Promise.all(
    entries.map(async (book) => {
      const key: Address = [profile, book.id]
      const [location, marks] = await Promise.all([
        tx.objectStore('positions').get(key),
        tx.objectStore('bookmarks').get(key),
      ])
      return { ...book, ...location, bookmarks: marks }
    }),
  )
  const study = await tx.objectStore('study').get(profile)
  const library = librarySchema.parse({ books, ...study })
  validateProfile(profile, library)
  return library
}

export function readBrowserLibrary(profile: Language) {
  return transaction((tx) => assemble(tx, profile))
}

export function updateBrowserReading(profile: Language, id: string, patch: ReadingPatch) {
  const key: Address = [profile, id]
  return transaction(
    async (tx) => {
      if (patch.progress !== undefined || patch.cfi !== undefined) {
        const store = tx.objectStore('positions')
        const previous = positionSchema.parse(await store.get(key))
        await store.put(
          { progress: patch.progress ?? previous.progress, cfi: patch.cfi ?? previous.cfi },
          key,
        )
      }
      if (patch.bookmarks !== undefined) {
        const store = tx.objectStore('bookmarks')
        if (!(await store.getKey(key))) throw new Error('书籍不存在')
        await store.put(bookmarksSchema.parse(patch.bookmarks), key)
      }
    },
    ['positions', 'bookmarks'],
  )
}

export function updateBrowserLibrary(profile: Language, mutate: Mutation, change?: FileChange) {
  return transaction(async (tx) => {
    const previous = await assemble(tx, profile)
    const next = mutate(previous)
    validateMutation(profile, previous, next, change)
    const files = tx.objectStore('files')
    if (change?.kind === 'insert') await files.add(change.file, [profile, change.id])
    if (change?.kind === 'remove') await files.delete([profile, change.id])
    await persist(tx, profile, next, previous)
    return next
  })
}

export function replaceBrowserLibraries(libraries: Record<Language, Library>, files: Map<string, File>) {
  return transaction(async (tx) => {
    for (const store of stores) await tx.objectStore(store).clear()
    for (const profile of languages.options) {
      const library = libraries[profile]
      for (const book of library.books) {
        if (book.sample) continue
        const data = files.get(book.id)
        if (!data) throw new Error('无法找到原书')
        await tx.objectStore('files').add(data, [profile, book.id])
      }
      await persist(tx, profile, library)
    }
  })
}

export async function browserFile(book: Book) {
  const db = await connect()
  try {
    const file = await db.get('files', [book.profile, book.id])
    if (!(file instanceof Blob)) throw new Error('书籍文件缺失，请重新导入')
    return file
  } finally {
    db.close()
  }
}
