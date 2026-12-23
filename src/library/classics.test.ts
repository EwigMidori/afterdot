// @vitest-environment node
import 'fake-indexeddb/auto'
import { readFile as readBytes } from 'node:fs/promises'
import { unzipSync } from 'fflate'
import { deleteDB } from 'idb'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { packArchive, unpackArchive } from '../backup/lib/archive'
import { readManifest } from '../backup/lib/manifest'
import { readTextBook } from '../engine/text'
import { aliceTranslations } from '../samples/alice'
import { classicsByProfile } from '../samples/classics'
import { commitLibrary, readFile, readLibrary, replaceLibraries, settings, updateReading } from './data'
import { guideBook, librarySchema } from './storage/model'

beforeEach(async () => {
  await deleteDB('afterdot-library')
  vi.stubGlobal(
    'fetch',
    vi.fn(async (path: string) => {
      const bytes = await readBytes(new URL(`../../public/${path}`, import.meta.url))
      return new Response(new Uint8Array(bytes))
    }),
  )
})

afterEach(() => {
  vi.unstubAllGlobals()
})

it.each(['en', 'ja'] as const)(
  '首次进入 %s 档案只取书目，包含两本完整公版原著且可解析全部章节',
  async (profile) => {
    const shelf = await readLibrary(profile)
    const first = guideBook(profile)
    const expected = classicsByProfile[profile]
    expect(expected).toHaveLength(2)
    expect(shelf.books.filter((item) => item.id === first.id)).toEqual([first])
    expect(shelf.books.filter((item) => item.edition === 'complete').map((item) => item.id)).toEqual(
      expected.map((item) => item.id),
    )
    expect(fetch).not.toHaveBeenCalled()
    await updateReading(profile, first.id, { progress: 0.6, cfi: 'saved' })
    expect(guideBook(profile)).toEqual(first)
    expect((await readLibrary(profile)).books[0].cfi).toBe('saved')

    for (const entry of expected) {
      const record = shelf.books.find((item) => item.id === entry.id)
      expect(record).toBeTruthy()
      if (!record) continue
      const file = await readFile(record)
      const text = await file.text()
      if (entry.id === 'alice') expect(aliceTranslations.every((item) => text.includes(item.en))).toBe(true)
      if (entry.id === 'botchan' || entry.id === 'ginga') expect(text).toContain('《')
      const parsed = await readTextBook(file)
      expect(parsed.toc).toHaveLength(entry.chapters)
      expect(parsed.toc?.every((item) => parsed.resolveHref(item.href))).toBe(true)
      parsed.destroy()
    }

    await commitLibrary(profile, (library) => ({
      ...library,
      books: library.books.filter((item) => item.id !== first.id),
    }))
    expect((await readLibrary(profile)).books.some((item) => item.id === first.id)).toBe(false)
  },
)

it('原有试读保留原文和定位，恢复前拒绝错档案或章节数异常的全本', async () => {
  const legacy = { ...guideBook('en'), edition: undefined, chapters: undefined }
  expect((await (await readFile(legacy)).text()).startsWith('Alice was beginning')).toBe(true)
  expect(fetch).not.toHaveBeenCalled()
  for (const patch of [{ profile: 'ja' }, { chapters: 8 }, { sample: undefined }, { id: 'unknown' }]) {
    expect(librarySchema.safeParse({ books: [{ ...guideBook('en'), ...patch }], words: [] }).success).toBe(
      false,
    )
  }
})

it('导出的完整 ZIP 保留全部四本原著的逐字节副本，恢复后定位和内置引用一致', async () => {
  const en = await readLibrary('en')
  const ja = await readLibrary('ja')
  const info = readManifest({
    format: 'Afterdot',
    version: 1,
    createdAt: new Date().toISOString(),
    preferences: settings.parse({}),
    last: 'alice',
    libraries: { en, ja },
    cache: [],
  })
  const zip = await packArchive(info, readFile)
  const contents = unzipSync(new Uint8Array(await zip.arrayBuffer()))
  const restore = await unpackArchive(zip, readTextBook)
  expect(restore.files.size).toBe(0)
  await replaceLibraries(restore.info.libraries, restore.files)
  for (const lang of ['en', 'ja'] as const) {
    const completeBooks = (await readLibrary(lang)).books.filter((book) => book.edition === 'complete')
    expect(completeBooks).toHaveLength(2)
    for (const book of completeBooks) {
      const bytes = new Uint8Array(await (await readFile(book)).arrayBuffer())
      expect(bytes.length).toBeGreaterThan(100000)
      expect(Buffer.from(bytes).equals(contents[`books/${book.id}.txt`])).toBe(true)
    }
  }
})
