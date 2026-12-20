// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { loadLevels } from './load-levels'
import { prepareLevels } from './packed-levels'

const example = { forms: 'run\nrunning\n', roots: '\nrun\n', tiers: '11' }

afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
})

it('后台成功解包后关闭 Worker，主线程不重复读包', async () => {
  const payload = await prepareLevels(example, false)
  const terminate = vi.fn()
  class Worker {
    onmessage?: (event: MessageEvent<unknown>) => void
    postMessage() {
      this.onmessage?.(new MessageEvent('message', { data: payload }))
    }
    terminate = terminate
  }
  vi.stubGlobal('Worker', Worker)
  const read = vi.fn().mockResolvedValue(example)
  const levels = await loadLevels('en', read, true)
  expect(levels.get('running')).toEqual({ level: 1, lemma: 'run' })
  expect(read).not.toHaveBeenCalled()
  expect(terminate).toHaveBeenCalledOnce()
})

it('WebView 禁用 Worker 时仍能通过本地资源还原原形', async () => {
  vi.stubGlobal('Worker', undefined)
  const read = vi.fn().mockResolvedValue(example)
  const levels = await loadLevels('en', read, true)
  expect(levels.get('running')).toEqual({ level: 1, lemma: 'run' })
  expect(read).toHaveBeenCalledExactlyOnceWith('en', 'levels')
})

it('无响应的 Worker 会被清理，并切到协作式解析', async () => {
  vi.useFakeTimers()
  const terminate = vi.fn()
  class Worker {
    postMessage() {}
    terminate = terminate
  }
  vi.stubGlobal('Worker', Worker)
  const read = vi.fn().mockResolvedValue(example)
  const pending = loadLevels('en', read, true)
  await vi.advanceTimersByTimeAsync(4001)
  const levels = await pending
  expect(levels.get('run')).toEqual({ level: 1, lemma: 'run' })
  expect(terminate).toHaveBeenCalledOnce()
  expect(read).toHaveBeenCalledExactlyOnceWith('en', 'levels')
})
