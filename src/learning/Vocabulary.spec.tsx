// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LearningView, newWord, type Word } from './index'
import { toggleKnown } from './word'

const example = {
  term: 'serene',
  sentence: 'A serene morning.',
  bookTitle: 'Book',
  translation: '',
  meaning: '平静',
}

function makeWords(count: number, status: 'learning' | 'known' = 'learning'): Word[] {
  return Array.from({ length: count }, (_, index) => {
    const word = newWord({
      ...example,
      id: `w-${index}`,
      term: `word-${index}`,
      sentence: `Example ${index}.`,
    })
    return status === 'known' ? toggleKnown(word) : word
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-05-15T12:00:00Z'))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function setup(words: Word[]) {
  const user = userEvent.setup()
  const onSave = vi.fn<(word: Word) => void>()
  const onDelete = vi.fn<(id: string) => void>()
  const onSaveBatch = vi.fn<(items: Word[]) => void>()
  const onDeleteBatch = vi.fn<(ids: string[]) => void>()
  const view = (items: Word[]) => (
    <LearningView
      mode="vocab"
      words={items}
      onSave={onSave}
      onDelete={onDelete}
      onSaveBatch={onSaveBatch}
      onDeleteBatch={onDeleteBatch}
    />
  )
  const { rerender } = render(view(words))
  const click = (name: string | RegExp) => user.click(screen.getByRole('button', { name }))
  return {
    user,
    onSave,
    onDelete,
    onSaveBatch,
    onDeleteBatch,
    click,
    update: (items: Word[]) => rerender(view(items)),
  }
}

it('词库为空时隐藏批量管理入口', () => {
  render(<LearningView mode="vocab" words={[]} onSave={vi.fn()} onDelete={vi.fn()} />)
  expect(screen.queryByRole('button', { name: '批量管理' })).toBeNull()
})

it('进入批量模式收起展开的编辑，退出后恢复词条操作', async () => {
  const { click, user } = setup(makeWords(2))
  await click(/word-0 平静/)
  expect(screen.getByRole('textbox', { name: '释义' })).toBeTruthy()
  await click('批量管理')
  expect(screen.queryByRole('textbox')).toBeNull()
  expect(screen.getAllByRole('checkbox')).toHaveLength(2)
  expect(screen.getByRole('button', { name: '完成' }).getAttribute('aria-pressed')).toBe('true')
  await user.click(screen.getByText('word-0'))
  expect(screen.getByRole('checkbox', { name: /word-0 平静/ }).getAttribute('aria-checked')).toBe('true')
  await click('完成')
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.getByRole('button', { name: '批量管理' })).toBeTruthy()
})

it('整行点击选择，支持全选本页、全选当前筛选并剔除失效选中', async () => {
  const words = makeWords(30)
  const { user, click, update } = setup(words)
  await click('批量管理')
  expect(screen.getByText('已选 0 项')).toBeTruthy()
  await user.click(screen.getByRole('checkbox', { name: /word-0 平静/ }))
  expect(screen.getByRole('checkbox', { name: /word-0 平静/ }).getAttribute('aria-checked')).toBe('true')
  expect(screen.getByText('已选 1 项')).toBeTruthy()
  await click('全选本页')
  expect(screen.getByText('已选 25 项')).toBeTruthy()
  await click('下一页')
  expect(screen.getAllByRole('checkbox')).toHaveLength(5)
  expect(screen.getByText('已选 25 项')).toBeTruthy()
  await click('全选当前筛选（全部 30 项）')
  expect(screen.getByText('已选 30 项')).toBeTruthy()
  await click('上一页')
  update(words.filter((word) => word.id !== 'w-0'))
  expect(screen.getByText('已选 29 项')).toBeTruthy()
  await click('清空选择')
  expect(screen.getByText('已选 0 项')).toBeTruthy()
  await user.click(screen.getByRole('checkbox', { name: /word-1 平静/ }))
  await click(/待补全/)
  expect(screen.getByText('已选 0 项')).toBeTruthy()
})

it('批量标为已掌握一次原子写入并清除选中', async () => {
  const words = makeWords(3)
  const { user, click, onSaveBatch, onSave, update } = setup(words)
  await click('批量管理')
  await user.click(screen.getByRole('checkbox', { name: /word-0 平静/ }))
  await user.click(screen.getByRole('checkbox', { name: /word-2 平静/ }))
  await click('标为已掌握')
  expect(onSaveBatch).toHaveBeenCalledTimes(1)
  const [changed] = onSaveBatch.mock.calls[0]
  expect(changed.map((word) => word.id)).toEqual(['w-0', 'w-2'])
  expect(changed.every((word) => word.status === 'known')).toBe(true)
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.getByText('已选 0 项')).toBeTruthy()
  update(words.map((word) => changed.find((item) => item.id === word.id) ?? word))
  expect(screen.getAllByRole('checkbox')).toHaveLength(1)
  expect(screen.queryByRole('button', { name: '移回学习中' })).toBeNull()
})

it('在已掌握筛选中可批量移回学习中', async () => {
  const { user, click, onSaveBatch } = setup(makeWords(2, 'known'))
  await click('批量管理')
  await user.click(screen.getByRole('checkbox', { name: /word-0 平静/ }))
  await user.click(screen.getByRole('checkbox', { name: /word-1 平静/ }))
  await click('移回学习中')
  expect(onSaveBatch).toHaveBeenCalledTimes(1)
  const [changed] = onSaveBatch.mock.calls[0]
  expect(changed.map((word) => word.status)).toEqual(['learning', 'learning'])
  expect(changed.every((word) => word.memory)).toBe(true)
  expect(screen.getByText('已选 0 项')).toBeTruthy()
})

it('批量删除二次确认，取消保留选择，确认后一次原子删除并退出批量模式', async () => {
  const { user, click, onDelete, onDeleteBatch, onSave } = setup(makeWords(3))
  await click('批量管理')
  await user.click(screen.getByRole('checkbox', { name: /word-0 平静/ }))
  await user.click(screen.getByRole('checkbox', { name: /word-1 平静/ }))
  await click('批量删除')
  expect(screen.getByText('删除选中的 2 个词条？删除后不可恢复')).toBeTruthy()
  expect(onDeleteBatch).not.toHaveBeenCalled()
  await click('取消')
  expect(onDeleteBatch).not.toHaveBeenCalled()
  expect(screen.getByText('已选 2 项')).toBeTruthy()
  await click('批量删除')
  await click('确认删除')
  expect(onDeleteBatch).toHaveBeenCalledExactlyOnceWith(['w-0', 'w-1'])
  expect(onDelete).not.toHaveBeenCalled()
  expect(onSave).not.toHaveBeenCalled()
  expect(screen.queryByRole('checkbox')).toBeNull()
  expect(screen.getByRole('button', { name: '批量管理' })).toBeTruthy()
})

it('未提供批量方法时按顺序降级调用 onSave 与 onDelete', async () => {
  const user = userEvent.setup()
  const words = makeWords(2)
  const onSave = vi.fn<(word: Word) => void>()
  const onDelete = vi.fn<(id: string) => void>()
  const props = { words, onSave, onDelete }
  const view = (items: Word[]) => <LearningView mode="vocab" {...props} words={items} />
  const { rerender } = render(view(words))
  await user.click(screen.getByRole('button', { name: '批量管理' }))
  await user.click(screen.getByRole('checkbox', { name: /word-0 平静/ }))
  await user.click(screen.getByRole('checkbox', { name: /word-1 平静/ }))
  await user.click(screen.getByRole('button', { name: '标为已掌握' }))
  expect(onSave.mock.calls.map(([word]) => word.id)).toEqual(['w-0', 'w-1'])
  expect(onSave.mock.calls.every(([word]) => word.status === 'known')).toBe(true)
  rerender(view(makeWords(2)))
  await user.click(screen.getByRole('checkbox', { name: /word-0 平静/ }))
  await user.click(screen.getByRole('checkbox', { name: /word-1 平静/ }))
  await user.click(screen.getByRole('button', { name: '批量删除' }))
  await user.click(screen.getByRole('button', { name: '确认删除' }))
  expect(onDelete.mock.calls.map(([id]) => id)).toEqual(['w-0', 'w-1'])
})

it('批量写入期间锁定按钮，重复点击只提交一次', async () => {
  let resolve!: () => void
  const pending = new Promise<void>((done) => {
    resolve = done
  })
  const onSaveBatch = vi.fn(() => pending)
  const user = userEvent.setup()
  render(
    <LearningView
      mode="vocab"
      words={makeWords(1)}
      onSave={vi.fn()}
      onDelete={vi.fn()}
      onSaveBatch={onSaveBatch}
    />,
  )
  await user.click(screen.getByRole('button', { name: '批量管理' }))
  await user.click(screen.getByRole('checkbox', { name: /word-0 平静/ }))
  const mark = screen.getByRole('button', { name: '标为已掌握' })
  const done = screen.getByRole('button', { name: '完成' })
  await user.click(mark)
  expect(mark).toHaveProperty('disabled', true)
  expect(done).toHaveProperty('disabled', true)
  await user.click(mark)
  expect(onSaveBatch).toHaveBeenCalledTimes(1)
  await act(async () => {
    resolve()
    await pending
  })
  await waitFor(() => expect(done).toHaveProperty('disabled', false))
  expect(screen.getByText('已选 0 项')).toBeTruthy()
})
