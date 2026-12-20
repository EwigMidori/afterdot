// @vitest-environment jsdom
import { expect, it, vi } from 'vitest'
import { saveToDevice } from './save'

it('原生写入按偏移分块并在全部写完后提交', async () => {
  const content = new Uint8Array(730_001)
  content.set([80, 75, 3, 4])
  const outgoing = vi.fn(async (action: string, _args: Record<string, unknown>) =>
    action === 'backup_start' ? 0 : null,
  )
  const progress = vi.fn()
  const result = await saveToDevice(new Blob([content]), outgoing, progress, new AbortController().signal)
  expect(result).toBe('saved')
  expect(outgoing.mock.calls.map((call) => call[0])).toEqual([
    'backup_start',
    'backup_chunk',
    'backup_chunk',
    'backup_chunk',
    'backup_finish',
  ])
  expect(outgoing.mock.calls.slice(1, 4).map(([, args]) => args.offset)).toEqual([0, 288 * 1024, 576 * 1024])
  expect(outgoing.mock.calls[1][1].data).toMatch(/^UEsDB/)
  expect(progress).toHaveBeenLastCalledWith(100)
})

it('在系统保存面板取消之后不写任何数据', async () => {
  const send = vi.fn(async () => null)
  const save = await saveToDevice(new Blob(['zip']), send, vi.fn(), new AbortController().signal)
  expect(save).toBe('cancelled')
  expect(send).toHaveBeenCalledOnce()
})

it('设备写入失败后只清理当前临时文件', async () => {
  const calls: string[] = []
  const outgoing = async (action: string, args: Record<string, unknown>) => {
    calls.push(action)
    if (action === 'backup_start') return 55
    expect(args.id).toBe(55)
    if (action === 'backup_chunk') throw new Error('full')
  }
  const operation = saveToDevice(new Blob(['data']), outgoing, vi.fn(), new AbortController().signal)
  await expect(operation).rejects.toThrow('full')
  expect(calls).toEqual(['backup_start', 'backup_chunk', 'backup_abort'])
})

it('尚未写完时取消导出，销毁临时输出', async () => {
  const controller = new AbortController()
  const outgoing = vi.fn(async (action: string) => {
    if (action === 'backup_start') return 41
    if (action === 'backup_chunk') controller.abort()
  })
  const operation = saveToDevice(new Blob(['data']), outgoing, vi.fn(), controller.signal)
  await expect(operation).rejects.toMatchObject({ name: 'AbortError' })
  expect(outgoing.mock.calls.map((call) => call[0])).toEqual(['backup_start', 'backup_chunk', 'backup_abort'])
})
