// @vitest-environment node
import 'fake-indexeddb/auto'
import { readFile } from 'node:fs/promises'
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate'
import { deleteDB } from 'idb'
import { expect, it, vi } from 'vitest'
import { newWord, rate } from '../../learning/word'
import { commitLibrary, readFile as readBook, readLibrary, settings } from '../../library/data'
import { packArchive, unpackArchive } from './archive'
import { exportStudyCache, restoreStudyCache } from './cache'
import { createArchive, restoreBackup } from './device'
import { limits, readManifest } from './manifest'

const time = Date.UTC(2026, 10, 29)
const reference = {
  id: 'novel',
  title: 'Winter',
  author: 'A',
  profile: 'en',
  format: 'epub',
  progress: 0.6,
  cfi: 'epubcfi(/6/2)',
  bookmarks: [{ cfi: 'epubcfi(/6/2)', progress: 0.6, chapter: 'One' }],
}
const japanese = { ...reference, id: 'winter', title: '冬', profile: 'ja', format: 'txt' }
const capture = newWord(
  {
    id: 'cat-1',
    term: '猫',
    reading: 'ねこ',
    meaning: '猫',
    bookTitle: '冬',
    sentence: '猫は眠る。',
    translation: '猫在睡觉。',
  },
  time,
)
const cache = [
  {
    context: { language: 'ja', task: 'word', text: '猫', sentence: '猫は眠る。', paragraph: '' },
    result: {
      lemma: '猫',
      pronunciation: 'ねこ',
      gloss: '猫',
      translation: '猫在睡觉。',
      explanation: '',
      pairs: [],
    },
  },
]
const record = {
  format: 'Afterdot',
  version: 1,
  createdAt: new Date(time).toISOString(),
  preferences: settings.parse({ profile: 'ja', fontSize: 19, theme: 'dark', furigana: 'difficult' }),
  last: 'winter',
  libraries: {
    en: { books: [reference], words: [], familiar: ['tree'] },
    ja: { books: [japanese], words: [rate(capture, 'good', time)], familiar: ['空'] },
  },
  cache,
}

it('旧备份默认关闭注音，拒绝无效注音模式', () => {
  const read = (furigana: unknown) =>
    readManifest({ ...record, preferences: { ...record.preferences, furigana } })
  expect(read(undefined).preferences.furigana).toBe('off')
  expect(() => read('unknown')).toThrow()
})

it('旧备份默认关闭阅读辅助着色，保留合法设置并拒绝无效枚举', () => {
  const read = (readingTint: unknown) =>
    readManifest({ ...record, preferences: { ...record.preferences, readingTint } })
  expect(read(undefined).preferences.readingTint).toBe('off')
  expect(read('pos-calm').preferences.readingTint).toBe('pos-calm')
  expect(read('beeline').preferences.readingTint).toBe('beeline')
  expect(() => read('unknown')).toThrow()
})

function archive(info: unknown = record, extra: Record<string, Uint8Array> = {}) {
  const data = zipSync(
    {
      'afterdot.json': strToU8(JSON.stringify(info)),
      'README.txt': strToU8('Afterdot'),
      'books/novel.epub': strToU8('ebook'),
      'books/winter.txt': strToU8('猫は眠る。'),
      ...extra,
    },
    { level: 0 },
  )
  return new Blob([data])
}

it('旧版 ZIP 恢复后本机保留查询记录，空备份清除旧记录', async ({ onTestFinished }) => {
  onTestFinished(() => restoreStudyCache([]))
  const preview = await unpackArchive(
    archive({ ...record, preferences: { ...record.preferences, online: true } }),
    async () => undefined,
  )
  await restoreStudyCache(preview.info.cache)
  expect(await exportStudyCache()).toEqual([
    {
      ...cache[0],
      context: { ...cache[0].context, explanationLanguage: 'zh-Hans' },
    },
  ])
  await restoreStudyCache([])
  expect(await exportStudyCache()).toEqual([])
})

it('v1 ZIP 在空书库恢复后添加英文释义，再以 v2 恢复两份复习计划、文件和查询', async ({ onTestFinished }) => {
  const data = new Map<string, string>()
  const storage = {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
    removeItem: (key: string) => data.delete(key),
  }
  const target = Object.assign(new EventTarget(), { localStorage: storage })
  vi.stubGlobal('window', target)
  vi.stubGlobal('localStorage', storage)
  onTestFinished(async () => {
    vi.unstubAllGlobals()
    await deleteDB('afterdot-library')
    await restoreStudyCache([])
  })
  const epub = new Uint8Array(
    await readFile(new URL('../../../tests/fixtures/reading.epub', import.meta.url)),
  )
  const legacy = {
    ...record,
    preferences: { ...record.preferences, online: true, explanationLanguage: undefined },
    libraries: {
      ...record.libraries,
      ja: {
        ...record.libraries.ja,
        words: [{ ...record.libraries.ja.words[0], explanationLanguage: undefined }],
      },
    },
    cache: ['word', 'sentence', 'grammar'].map((task) => ({
      context: { ...cache[0].context, task, text: task === 'word' ? '猫' : '猫は眠る。' },
      result: { ...cache[0].result, explanation: 'は提示话题。' },
    })),
  }
  const validate = async () => undefined
  const old = await unpackArchive(archive(legacy, { 'books/novel.epub': epub }), validate)
  await restoreBackup(old, settings.parse({ online: false }))
  expect(JSON.parse(data.get('prefs') ?? 'null')).toMatchObject({
    online: false,
    explanationLanguage: 'zh-Hans',
  })
  expect(data.get('last')).toBe('winter')
  expect((await readLibrary('ja')).words).toEqual(record.libraries.ja.words)
  const second = rate(
    newWord(
      {
        ...capture,
        id: 'cat-2',
        explanationLanguage: 'en',
        meaning: 'cat',
        translation: 'The cat sleeps.',
      },
      time + 1,
    ),
    'easy',
    time + 1,
  )
  await commitLibrary('ja', (library) => ({ ...library, words: [...library.words, second] }))
  const answers = await exportStudyCache()
  expect(answers.map((entry) => entry.context.explanationLanguage)).toEqual(['zh-Hans', 'zh-Hans', 'zh-Hans'])
  const prefs = settings.parse({ ...old.info.preferences, online: false, explanationLanguage: 'en' })
  const zip = await createArchive(prefs, new AbortController().signal)
  await deleteDB('afterdot-library')
  await restoreStudyCache([])
  data.clear()
  const preview = await unpackArchive(zip, validate)
  expect(preview.info.version).toBe(2)
  await restoreBackup(preview, prefs)
  expect(data.get('last')).toBe('winter')
  expect(JSON.parse(data.get('prefs') ?? 'null')).toEqual(prefs)
  expect(await exportStudyCache()).toEqual(answers)
  const ja = await readLibrary('ja')
  const en = await readLibrary('en')
  expect(ja).toEqual({ ...record.libraries.ja, words: [...record.libraries.ja.words, second] })
  expect(en).toEqual(record.libraries.en)
  expect(await (await readBook(ja.books[0])).text()).toBe('猫は眠る。')
  expect(new Uint8Array(await (await readBook(en.books[0])).arrayBuffer())).toEqual(epub)
})

it('输出可独立读取的 ZIP，跨语言保留书籍、进度、调度日期和查询结果，并排除凭证', async () => {
  const info = readManifest({
    ...record,
    deviceToken: 'private',
    invite: 'private',
    preferences: { ...record.preferences, key: 'private' },
  })
  const epub = await readFile(new URL('../../../tests/fixtures/reading.epub', import.meta.url))
  const zip = await packArchive(info, async (book) =>
    book.profile === 'en'
      ? new File([new Uint8Array(epub)], 'book.epub')
      : new File(['猫は眠る。'], '冬.txt'),
  )
  const raw = unzipSync(new Uint8Array(await zip.arrayBuffer()))
  expect(Object.keys(raw)).toEqual(['afterdot.json', 'README.txt', 'books/novel.epub', 'books/winter.txt'])
  expect(strFromU8(raw['afterdot.json'])).not.toContain('private')
  const validate = vi.fn(async () => undefined)
  const restored = await unpackArchive(zip, validate)
  expect(validate).toHaveBeenCalledTimes(2)
  expect(restored.info).toEqual({ ...info, version: 2 })
  const [saved] = restored.info.libraries.ja.words
  expect(saved.memory?.due).toBeInstanceOf(Date)
  expect(saved.history?.[0].reviewed).toEqual(new Date(time))
  expect(saved.memory?.repetitions).toEqual(1)
  expect(await restored.files.get('winter')?.text()).toBe('猫は眠る。')
  const file = restored.files.get('novel')
  expect(file).toBeDefined()
  if (file) expect(new Uint8Array(await file.arrayBuffer())).toEqual(new Uint8Array(epub))
})

it('拒绝损坏或跨档案的备份，并在读取原书前检查版本与替换范围', async () => {
  const validate = vi.fn(async () => undefined)
  const rejected = [
    archive({ ...record, version: 2 }),
    archive(record, { '../books/extra.txt': strToU8('extra') }),
    archive({ ...record, last: 'novel' }),
    archive({ ...record, preferences: { ...record.preferences, fontSize: 1000 } }),
    archive({ ...record, preferences: { ...record.preferences, study: { ja: { level: 2 } } } }),
    archive({ ...record, libraries: { ...record.libraries, en: { books: [reference], words: [] } } }),
    archive({
      ...record,
      libraries: { ...record.libraries, en: { ...record.libraries.en, books: [japanese] } },
    }),
    archive({
      ...record,
      libraries: {
        ...record.libraries,
        en: { ...record.libraries.en, books: [{ ...reference, id: 'winter' }] },
      },
    }),
    archive({ ...record, cache: [{ ...cache[0], key: 'private' }] }),
    archive({
      ...record,
      libraries: {
        ...record.libraries,
        ja: { ...record.libraries.ja, words: [{ ...capture, created: 'lost' }] },
      },
    }),
    archive().slice(0, -5),
    new Blob([new Uint8Array(22)]),
    archive(record, { 'books/winter.txt': new Uint8Array() }),
  ]
  for (const file of rejected)
    await expect(unpackArchive(file, validate)).rejects.toMatchObject({ kind: 'archive' })
  await expect(unpackArchive(archive({ ...record, version: 3 }), validate)).rejects.toMatchObject({
    kind: 'version',
  })
  expect(validate).not.toHaveBeenCalled()
})

it.each([
  ['mobi', 'application/x-mobipocket-ebook'],
  ['azw3', 'application/vnd.amazon.ebook'],
] as const)('整机备份按 %s 原格式还原二进制数据，重新校验原书', async (format, mime) => {
  const info = readManifest({
    ...record,
    libraries: { ...record.libraries, en: { ...record.libraries.en, books: [{ ...reference, format }] } },
  })
  const bytes = new Uint8Array([255, 0, 128, 1, 9])
  const packed = await packArchive(info, async (book) =>
    book.id === 'novel' ? new File([bytes], `book.${format}`) : new File(['冬'], 'winter.txt'),
  )
  const validate = vi.fn(async (_file: File) => undefined)
  const restored = await unpackArchive(packed, validate)
  const file = restored.files.get('novel')
  if (!file) throw new Error('缺少原书')
  expect(file.name).toBe(`novel.${format}`)
  expect(file.type).toBe(mime)
  expect(new Uint8Array(await file.arrayBuffer())).toEqual(bytes)
  expect(validate).toHaveBeenCalledWith(file)
  expect(restored.info.libraries.en.books).toEqual([{ ...reference, format }])
})

it('在读取任意成员前拒绝伪造的解包尺寸和重复路径', async () => {
  const validate = vi.fn(async () => undefined)
  const bytes = await archive().arrayBuffer()
  const view = new DataView(bytes)
  const central = view.getUint32(bytes.byteLength - 6, true)
  view.setUint32(central + 20, limits.manifest + 1, true)
  view.setUint32(central + 24, limits.manifest + 1, true)
  await expect(unpackArchive(new Blob([bytes]), validate)).rejects.toMatchObject({ kind: 'size' })
  const duplicate = await archive(record, { 'books/spring.txt': strToU8('extra') }).arrayBuffer()
  const source = new Uint8Array(duplicate)
  const winter = strToU8('books/winter.txt')
  const spring = strToU8('books/spring.txt')
  for (let offset = 0; offset < source.length; offset++) {
    if (spring.every((value, index) => value === source[offset + index])) source.set(winter, offset)
  }
  await expect(unpackArchive(new Blob([source]), validate)).rejects.toMatchObject({ kind: 'archive' })
  expect(validate).not.toHaveBeenCalled()
})

it('拒绝原书解析失败的备份', async () => {
  const invalid = async () => {
    throw new Error('book unreadable')
  }
  await expect(unpackArchive(archive(), invalid)).rejects.toMatchObject({ kind: 'archive' })
})

it('老版备份无 syncFile 与 readingActivity 时 100% 兼容，新版备份支持跳过 syncFile=false 二进制与保留阅读日志', async () => {
  // Legacy v1 manifest without syncFile or readingActivity restores cleanly.
  const legacyPreview = await unpackArchive(archive(record), async () => undefined)
  expect(legacyPreview.info.readingActivity).toBeUndefined()
  expect(legacyPreview.info.libraries.en.books[0].syncFile).toBeUndefined()

  // Sync-mode archive skips binary for syncFile: false books while keeping metadata and readingActivity.
  const activity = [
    { deviceId: 'mac-1', date: '2026-12-22', seconds: 900, enWords: 1200, jaChars: 0 },
    { deviceId: 'ios-1', date: '2026-12-22', seconds: 420, enWords: 0, jaChars: 800 },
  ]
  const unsyncedInfo = readManifest({
    ...record,
    version: 2,
    preferences: { ...record.preferences, explanationLanguage: 'zh-Hans' },
    libraries: {
      en: { books: [{ ...reference, syncFile: false, fileBytes: 5120 }], words: [], familiar: ['tree'] },
      ja: { books: [japanese], words: [rate(capture, 'good', time)], familiar: ['空'] },
    },
    cache: [{ ...cache[0], context: { ...cache[0].context, explanationLanguage: 'zh-Hans' } }],
    readingActivity: activity,
  })
  const reader = vi.fn(async (book: { id: string }) =>
    book.id === 'winter' ? new File(['猫は眠る。'], 'winter.txt') : new File(['unused'], 'novel.epub'),
  )
  const syncZip = await packArchive(unsyncedInfo, reader, { includeUnsyncedFiles: false })
  expect(reader).toHaveBeenCalledTimes(1)
  const entries = Object.keys(unzipSync(new Uint8Array(await syncZip.arrayBuffer())))
  expect(entries).toEqual(['afterdot.json', 'README.txt', 'books/winter.txt'])

  const validate = vi.fn(async () => undefined)
  const unpacked = await unpackArchive(syncZip, validate)
  expect(validate).toHaveBeenCalledTimes(1)
  expect(unpacked.files.has('novel')).toBe(false)
  expect(unpacked.files.has('winter')).toBe(true)
  expect(unpacked.info.libraries.en.books[0]).toMatchObject({
    id: 'novel',
    progress: 0.6,
    cfi: 'epubcfi(/6/2)',
    syncFile: false,
    fileBytes: 5120,
  })
  expect(unpacked.info.readingActivity).toEqual(activity)

  // Missing binary for a book with syncFile !== false MUST still fail closed as corrupt archive.
  const missingSyncedZip = new Blob([
    zipSync(
      {
        'afterdot.json': strToU8(JSON.stringify(record)),
        'README.txt': strToU8('Afterdot'),
        'books/winter.txt': strToU8('猫は眠る。'),
      },
      { level: 0 },
    ),
  ])
  await expect(
    unpackArchive(
      missingSyncedZip,
      vi.fn(async () => undefined),
    ),
  ).rejects.toMatchObject({
    kind: 'archive',
  })
})
