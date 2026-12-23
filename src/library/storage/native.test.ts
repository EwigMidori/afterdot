// @vitest-environment jsdom
import { beforeEach, expect, it, vi } from 'vitest'
import { newWord, rate, upsertWord } from '../../learning/word'
import {
  type Book,
  BookFileNotSyncedError,
  commitLibrary,
  readFile,
  readLibrary,
  replaceLibraries,
  updateReading,
} from '../data'
import { readAsset, stageFiles } from './transfer'

const { invoke } = vi.hoisted(() => ({ invoke: vi.fn<(name: string, args: unknown) => Promise<unknown>>() }))
vi.mock('@tauri-apps/api/core', () => ({ isTauri: () => true, invoke }))

const token = '6866066e-0a36-4e01-ad8c-c0d9c6b59402'
const book: Book = {
  id: 'novel',
  profile: 'en',
  title: 'Novel',
  author: 'Author',
  format: 'txt',
  cover: 'data:image/png;base64,AA==',
  cfi: 'a',
  progress: 0,
  bookmarks: [],
}
const first = newWord(
  {
    id: 'one',
    term: 'runs',
    lemma: 'run',
    sentence: 'He runs a shop.',
    meaning: '经营',
    bookTitle: 'Novel',
    translation: '他经营一家店。',
  },
  1000,
)
const extra = newWord(
  {
    id: 'two',
    term: 'ran',
    lemma: 'run',
    sentence: 'She ran a school.',
    meaning: '经营',
    bookTitle: 'Another',
    translation: '她经营一所学校。',
  },
  1500,
)
const original = JSON.parse(
  JSON.stringify({
    revision: 2,
    books: [book],
    words: [first],
    familiar: ['novel'],
    assets: { novel: { token, bytes: 10 } },
  }),
)
beforeEach(() => {
  invoke.mockReset().mockResolvedValue(null)
})

it('仅翻页时 IPC 只发送书籍 ID 和变化的阅读字段，完全绕开书架读取', async () => {
  await updateReading('en', book.id, { progress: 0.25, cfi: 'b' })
  expect(invoke.mock.calls).toEqual([
    [
      'library_write',
      {
        request: {
          kind: 'reading',
          profile: 'en',
          id: 'novel',
          patch: { progress: 0.25, cfi: 'b' },
        },
      },
    ],
  ])
})

it('原生交错更新时串行推送，追加其他来源的例句与评分各一次，避免重发书封和熟词', async () => {
  invoke.mockResolvedValueOnce(original)
  const loaded = await readLibrary('en')
  expect(loaded.words[0].memory?.due).toBeInstanceOf(Date)
  const add = (word: typeof first) =>
    commitLibrary('en', (prev) => ({ ...prev, words: upsertWord(prev.words, word) }))
  const reviewed = rate(first, 'good', 2000)
  const mark = { progress: 0.5, cfi: 'b', chapter: 'Two' }
  const [, , , , latest] = await Promise.all([
    updateReading('en', book.id, { progress: 0.5, cfi: 'b' }),
    add(extra),
    updateReading('en', book.id, { bookmarks: [mark] }),
    updateReading('en', book.id, { progress: 0.65, cfi: 'c' }),
    add(reviewed),
  ])
  expect(latest.books[0]).toEqual({ ...book, cfi: 'c', progress: 0.65, bookmarks: [mark] })
  expect(latest.familiar).toBe(loaded.familiar)
  expect(latest.words).toHaveLength(1)
  expect(latest.words[0]).toMatchObject({
    history: reviewed.history,
    memory: reviewed.memory,
    contexts: [{ sentence: extra.sentence }],
  })
  const requests = invoke.mock.calls.slice(1)
  expect(requests).toHaveLength(5)
  expect(JSON.stringify(requests)).not.toContain('base64')
  expect(JSON.stringify(requests)).not.toContain('familiar')
  expect(requests[1][1]).toMatchObject({
    request: { kind: 'save', change: { revision: 2, books: { put: [], reorder: [], remove: [] } } },
  })
  expect(requests[4][1]).toMatchObject({ request: { kind: 'save', change: { revision: 3 } } })
})

it('多窗口冲突会清除缓存，下次保存根据最新数据重算', async () => {
  invoke.mockResolvedValueOnce(original)
  await readLibrary('en')
  invoke.mockRejectedValueOnce('conflict')
  await expect(commitLibrary('en', (prev) => ({ ...prev, familiar: ['stale'] }))).rejects.toThrow('其他窗口')
  invoke.mockResolvedValueOnce({ ...original, revision: 3, familiar: ['fresh'] })
  const state = await commitLibrary('en', (prev) => ({ ...prev, familiar: [...prev.familiar, 'next'] }))
  expect(state.familiar).toEqual(['fresh', 'next'])
  expect(invoke).toHaveBeenLastCalledWith(
    'library_write',
    expect.objectContaining({
      request: expect.objectContaining({ change: expect.objectContaining({ revision: 3 }) }),
    }),
  )
})

it('原生存取保留短句的显式类型与历史', async () => {
  const card = rate(
    newWord(
      { ...first, id: 'stop', kind: 'sentence', term: 'Stop', sentence: 'Stop!', meaning: '停！' },
      1000,
    ),
    'good',
    1000,
  )
  invoke.mockResolvedValueOnce(original)
  await readLibrary('en')
  await commitLibrary('en', (library) => ({ ...library, words: upsertWord(library.words, card) }))
  expect(invoke.mock.calls[1][1]).toMatchObject({
    request: { change: { words: { put: [{ record: { kind: 'sentence', history: card.history } }] } } },
  })
  invoke.mockResolvedValueOnce(JSON.parse(JSON.stringify({ ...original, revision: 3, words: [card, first] })))
  expect((await readLibrary('en')).words).toEqual([card, first])
})

it('最后一个书籍分块失败会清理暂存，阻止提交整机恢复', async () => {
  const big = new File([new Uint8Array(768 * 1024 + 1)], 'book.txt')
  invoke
    .mockResolvedValueOnce(original)
    .mockResolvedValueOnce(null)
    .mockResolvedValueOnce(undefined)
    .mockRejectedValueOnce('storage')
  await expect(
    replaceLibraries(
      {
        en: { books: [book], words: [], familiar: [] },
        ja: { books: [], words: [], familiar: [] },
      },
      new Map([[book.id, big]]),
    ),
  ).rejects.toThrow('恢复失败')
  expect(invoke.mock.calls.map(([name]) => name)).toEqual([
    'library_load',
    'library_load',
    'library_stage',
    'library_stage',
    'library_discard',
  ])
  expect(invoke.mock.calls[3][1]).toMatchObject({
    part: { offset: 768 * 1024, bytes: big.size, body: 'AA==' },
  })
})

it('多块文件分批上传并按顺序传回，拒绝截断内容', async () => {
  const big = new File([new Uint8Array(768 * 1024), new Uint8Array([17, 18])], 'book.txt')
  const assets = await stageFiles(new Map([[book.id, big]]), async (uploaded) => uploaded)
  const asset = assets.get(book.id)
  if (!asset) throw new Error('上传没有返回文件引用')
  expect(asset.bytes).toBe(big.size)
  expect(invoke.mock.calls[1][1]).toMatchObject({ part: { offset: 768 * 1024, body: 'ERI=' } })
  invoke.mockResolvedValueOnce(new ArrayBuffer(768 * 1024)).mockResolvedValueOnce([17, 18])
  const blob = await readAsset(book, asset)
  expect(blob.size).toBe(big.size)
  invoke.mockResolvedValueOnce(new ArrayBuffer(1))
  await expect(readAsset(book, asset)).rejects.toThrow('数据不完整')
})

it('关闭详情时中断本机文件的后续分块请求', async () => {
  const controller = new AbortController()
  const bytes = 768 * 1024
  invoke.mockImplementationOnce(async () => {
    controller.abort()
    return new ArrayBuffer(bytes)
  })
  await expect(readAsset(book, { token, bytes: bytes + 1 }, controller.signal)).rejects.toMatchObject({
    name: 'AbortError',
  })
  expect(invoke).toHaveBeenCalledTimes(1)
})

it.each([
  ['mobi', 'application/x-mobipocket-ebook'],
  ['azw3', 'application/vnd.amazon.ebook'],
] as const)('从原生书库读回 %s 文件时还原对应的媒体类型', async (format, mime) => {
  invoke.mockResolvedValueOnce([255, 0, 31])
  const blob = await readAsset({ ...book, format }, { token, bytes: 3 })
  expect(blob.type).toBe(mime)
  expect(blob.size).toBe(3)
})

it('原生书库支持 syncFile=false 仅元数据书籍读取提示、file_not_synced 映射与后续补绑原书', async () => {
  const metadataOnly: Book = { ...book, id: 'remote-book', syncFile: false, fileBytes: 4 }
  invoke.mockResolvedValueOnce(
    JSON.parse(
      JSON.stringify({
        revision: 1,
        books: [metadataOnly],
        words: [],
        familiar: [],
        assets: {},
      }),
    ),
  )
  const loaded = await readLibrary('en')
  expect(loaded.books).toEqual([metadataOnly])
  await expect(readFile(metadataOnly)).rejects.toBeInstanceOf(BookFileNotSyncedError)

  invoke.mockRejectedValueOnce('file_not_synced')
  await expect(readAsset(metadataOnly, { token, bytes: 4 })).rejects.toBeInstanceOf(BookFileNotSyncedError)

  // Re-attaching the original file on an unchanged Book record still sends upload token in put.
  const attached = new File([new Uint8Array([1, 2, 3, 4])], 'remote.txt')
  invoke.mockResolvedValueOnce(undefined).mockResolvedValueOnce(undefined)
  await commitLibrary('en', (prev) => prev, { kind: 'insert', id: metadataOnly.id, file: attached })
  const writeCall = invoke.mock.calls.find(([name]) => name === 'library_write')
  expect(writeCall?.[1]).toMatchObject({
    request: {
      kind: 'save',
      change: {
        books: {
          put: [{ position: 0, record: { id: 'remote-book', syncFile: false }, upload: expect.any(String) }],
        },
      },
    },
  })

  // Once bound in native assets, a second insert is rejected before staging any IPC upload.
  const callsBefore = invoke.mock.calls.length
  await expect(
    commitLibrary('en', (prev) => prev, { kind: 'insert', id: metadataOnly.id, file: attached }),
  ).rejects.toThrow(/已存在|already exists/)
  expect(invoke.mock.calls.length).toBe(callsBefore)
})
