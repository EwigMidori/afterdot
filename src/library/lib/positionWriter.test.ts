import { afterEach, expect, it, vi } from 'vitest'
import { positionWriter } from './positionWriter'

afterEach(() => {
  vi.useRealTimers()
})
it('合并连续翻页，书签与最终位置一并提交', async () => {
  vi.useFakeTimers()
  const save = vi.fn().mockResolvedValue(undefined)
  const writer = positionWriter(save, vi.fn())
  for (let page = 0; page < 10; page++) {
    writer.move({ cfi: String(page), progress: page / 10 })
    await vi.advanceTimersByTimeAsync(90)
  }
  expect(save).not.toHaveBeenCalled()
  writer.flush({ bookmarks: [] })
  expect(save).toHaveBeenCalledExactlyOnceWith({ cfi: '9', progress: 0.9, bookmarks: [] })
  expect(writer.finish()).toEqual({ cfi: '9', progress: 0.9 })
  await vi.runAllTimersAsync()
  expect(save).toHaveBeenCalledTimes(1)
})
it('持续滚动定期写入，退出同步发起最后一次保存', async () => {
  vi.useFakeTimers()
  const save = vi.fn().mockResolvedValue(undefined)
  const writer = positionWriter(save, vi.fn())
  for (let i = 0; i < 10; i++) {
    writer.move({ cfi: String(i), progress: i / 10 })
    await vi.advanceTimersByTimeAsync(200)
  }
  expect(save).toHaveBeenCalledOnce()
  writer.finish()
  expect(save).toHaveBeenLastCalledWith({ cfi: '9', progress: 0.9 })
  expect(vi.getTimerCount()).toBe(0)
})
