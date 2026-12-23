import { expect, it, vi } from 'vitest'
import { settings } from '../../library/data'
import { type Preview, readManifest } from './manifest'
import { restore } from './restore'

const empty = { books: [], words: [], familiar: [] }
const preview: Preview = {
  info: readManifest({
    format: 'Afterdot',
    version: 1,
    createdAt: '2026-11-01T00:00:00.000Z',
    preferences: settings.parse({ profile: 'ja', mode: 'list' }),
    last: null,
    libraries: { en: empty, ja: empty },
    cache: [],
  }),
  files: new Map(),
}

function destination() {
  const values = new Map([
    ['prefs', 'previous'],
    ['last', 'old-book'],
    ['unrelated', 'keep'],
  ])
  const store = {
    getItem: (id: string) => values.get(id) ?? null,
    setItem: (id: string, value: string) => {
      values.set(id, value)
    },
    removeItem: (id: string) => {
      values.delete(id)
    },
  }
  const readCache = vi.fn(async () => [])
  const writeCache = vi.fn(async () => {})
  const replace = vi.fn(async () => {})
  return { storage: store, readCache, writeCache, replace }
}

it('成功恢复只调整阅读偏好与打开的书籍，其他本机数据保持原样', async () => {
  const target = destination()
  await restore(preview, target)
  expect(target.storage.getItem('prefs')).toBe(JSON.stringify(preview.info.preferences))
  expect(target.storage.getItem('last')).toBeNull()
  expect(target.storage.getItem('unrelated')).toBe('keep')
  expect(target.replace).toHaveBeenCalledWith(preview.info.libraries, preview.files)
})

it('书籍事务失败时还原偏好、原书位置和缓存', async () => {
  const target = destination()
  target.replace.mockRejectedValueOnce(new Error('storage full'))
  await expect(restore(preview, target)).rejects.toMatchObject({ kind: 'restore' })
  expect(target.storage.getItem('prefs')).toBe('previous')
  expect(target.storage.getItem('last')).toBe('old-book')
  expect(target.writeCache).toHaveBeenCalledTimes(2)
  expect(target.writeCache).toHaveBeenLastCalledWith(await target.readCache.mock.results[0].value)
})

it('缓存或偏好保存失败时，书籍事务尚未执行', async () => {
  const target = destination()
  target.writeCache.mockRejectedValueOnce(new Error('cache blocked'))
  await expect(restore(preview, target)).rejects.toMatchObject({ kind: 'restore' })
  target.storage.setItem = () => {
    throw new Error('permission denied')
  }
  await expect(restore(preview, target)).rejects.toMatchObject({ kind: 'restore' })
  expect(target.replace).not.toHaveBeenCalled()
  expect(target.storage.getItem('prefs')).toBe('previous')
})

it('回退失败独立呈现，保留原始错误', async () => {
  const target = destination()
  target.writeCache.mockResolvedValueOnce(undefined).mockRejectedValueOnce(new Error('device fault'))
  target.replace.mockRejectedValueOnce(new Error('full'))
  await expect(restore(preview, target)).rejects.toMatchObject({
    kind: 'rollback',
    cause: expect.any(AggregateError),
  })
  expect(target.storage.getItem('last')).toBe('old-book')
})

it('恢复与回滚同步保护 readingActivity，老版无此字段时清空并可回滚', async () => {
  const previousActivity = [{ deviceId: 'dev-1', date: '2026-12-20', seconds: 300, enWords: 500, jaChars: 0 }]
  const incomingActivity = [
    { deviceId: 'dev-2', date: '2026-12-21', seconds: 900, enWords: 0, jaChars: 1200 },
  ]
  const target = {
    ...destination(),
    readActivity: vi.fn(async () => previousActivity),
    writeActivity: vi.fn(async () => {}),
  }
  const withActivity: Preview = {
    info: readManifest({ ...preview.info, readingActivity: incomingActivity }),
    files: new Map(),
  }
  await restore(withActivity, target)
  expect(target.writeActivity).toHaveBeenCalledWith(incomingActivity)

  // Roll back readingActivity when library replacement fails.
  target.writeActivity.mockClear()
  target.replace.mockRejectedValueOnce(new Error('disk full'))
  await expect(restore(preview, target)).rejects.toMatchObject({ kind: 'restore' })
  expect(target.writeActivity).toHaveBeenNthCalledWith(1, [])
  expect(target.writeActivity).toHaveBeenNthCalledWith(2, previousActivity)
})
