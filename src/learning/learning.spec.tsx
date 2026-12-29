// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LearningView, newWord, type Word } from './index'
import { rate, toggleKnown } from './word'

const example = {
  id: 'run-counter-to',
  term: 'run counter to',
  sentence: 'These facts run counter to our expectations.',
  bookTitle: 'Essays',
  translation: '这些事实与我们的预期相悖。',
  meaning: '与……相悖',
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-05-15T12:00:00Z'))
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

function setup(mode: 'vocab' | 'review', words: Word[]) {
  const user = userEvent.setup()
  const onSave = vi.fn<(updated: Word) => void>()
  const onDelete = vi.fn<(id: string) => void>()
  const view = (items: Word[]) => (
    <LearningView mode={mode} words={items} onSave={onSave} onDelete={onDelete} />
  )
  const { rerender } = render(view(words))
  const click = (name: string | RegExp) => user.click(screen.getByRole('button', { name }))
  return { user, onSave, onDelete, click, update: (items: Word[]) => rerender(view(items)) }
}

it('复习右上进入词库，返回同一次到期保留翻面，只渲染当前页面', async () => {
  const user = userEvent.setup()
  const word = newWord(example)
  const navigate = vi.fn<(mode: 'vocab' | 'review') => void>()
  const renderMode = (mode: 'vocab' | 'review', current: Word) => (
    <LearningView mode={mode} words={[current]} navigate={navigate} onSave={vi.fn()} onDelete={vi.fn()} />
  )
  const view = render(renderMode('review', word))
  await user.click(screen.getByRole('button', { name: '显示释义' }))
  await user.click(screen.getByRole('button', { name: '词库' }))
  expect(navigate).toHaveBeenLastCalledWith('vocab')
  view.rerender(renderMode('vocab', word))
  expect(screen.queryByRole('heading', { name: '复习' })).toBeNull()
  expect(view.container.querySelector('.learn-recall')).toBeNull()
  await user.click(screen.getByRole('button', { name: '返回复习' }))
  expect(navigate).toHaveBeenLastCalledWith('review')
  view.rerender(renderMode('review', structuredClone(word)))
  expect(screen.getByRole('button', { name: /良好/ })).toBeTruthy()
  expect(view.container.querySelector('.learn-row')).toBeNull()
  view.rerender(renderMode('vocab', word))
  const reviewed = rate(word, 'good')
  vi.setSystemTime(reviewed.memory?.due ?? Date.now())
  view.rerender(renderMode('review', reviewed))
  expect(screen.getByRole('button', { name: '显示释义' })).toBeTruthy()
  expect(screen.queryByText(word.meaning)).toBeNull()
})

it('复习先展示原句，翻面可见释义，评分后新卡重新隐藏答案', async () => {
  const word = newWord(example)
  const other = newWord({
    ...example,
    id: 'walk',
    term: 'walk',
    sentence: 'We walk home.',
    meaning: '步行',
    translation: '我们步行回家。',
  })
  const { click, onSave, update } = setup('review', [word, other])
  const card = within(screen.getByRole('article'))
  expect(card.getByText(example.term, { selector: 'mark' })).toBeTruthy()
  expect(screen.getByRole('article').textContent).toContain(example.sentence)
  expect(card.queryByText(word.meaning)).toBeNull()
  expect(card.queryByText(example.translation)).toBeNull()

  await click('显示释义')
  expect(card.getByText(word.meaning)).toBeTruthy()
  expect(card.getByText(example.translation)).toBeTruthy()
  expect(onSave).not.toHaveBeenCalled()
  await click(/良好/)
  expect(onSave).toHaveBeenCalledTimes(1)
  const [updated] = onSave.mock.calls[0]
  expect(updated.id).toBe(word.id)
  expect(updated.memory?.repetitions).toBe(1)
  expect(updated.memory?.due.getTime()).toBeGreaterThan(Date.now())
  update([updated, other])
  expect(screen.getByText(other.term, { selector: 'mark' })).toBeTruthy()
  expect(screen.queryByText(other.meaning)).toBeNull()
  expect(screen.getByRole('button', { name: '显示释义' })).toBeTruthy()
})

it('词库按可复用的搭配展示，打开例句标出原来的词形', async () => {
  const word = newWord({
    ...example,
    term: 'on his first entering',
    sentence: 'I met him on his first entering the room.',
    lemma: "on one's first doing",
    meaning: '初次做某事时',
  })
  const { click } = setup('vocab', [word])
  await click("on one's first doing 初次做某事时")
  expect(screen.getByText('on his first entering', { selector: 'mark' })).toBeTruthy()
})

it('切换到待补全，填写有效释义后保留原书语境并加入复习', async () => {
  const pending = newWord({ ...example, meaning: '' })
  const { click, user, onSave } = setup('vocab', [
    pending,
    newWord({ ...example, term: 'facts', id: 'facts', meaning: '事实' }),
  ])
  expect(screen.queryByRole('button', { name: /run counter to/ })).toBeNull()
  await click(/待补全/)
  await click(/run counter to/)
  const field = screen.getByRole('textbox', { name: '释义' })
  await user.type(field, '  ')
  await click('保存并加入复习')
  expect(onSave).not.toHaveBeenCalled()
  await user.type(field, example.meaning)
  await click('保存并加入复习')
  expect(onSave).toHaveBeenCalledTimes(1)
  expect(onSave.mock.calls[0][0]).toMatchObject({
    ...example,
    status: 'learning',
    memory: { repetitions: 0 },
  })
})

it('从复习标熟后结束本轮，撤销熟词可恢复到期卡', async () => {
  const word = newWord(example)
  const { click, onSave, update } = setup('review', [word])
  await click('标为熟词')
  const [known] = onSave.mock.calls[0]
  expect(known.status).toBe('known')
  update([known])
  expect(screen.getByRole('status').textContent).toContain('暂无待复习')
  update([toggleKnown(known)])
  expect(screen.getByRole('button', { name: '显示释义' })).toBeTruthy()
})

it('删除需要确认，取消后保留词条与编辑内容', async () => {
  const { click, user, onDelete, onSave } = setup('vocab', [newWord(example)])
  await click(/run counter to/)
  const field = screen.getByRole('textbox', { name: '释义' })
  await user.clear(field)
  await user.type(field, '与……相反')
  await click('删除词条')
  await click('取消')
  expect(onDelete).not.toHaveBeenCalled()
  expect(screen.getByDisplayValue('与……相反')).toBe(field)
  await click('删除词条')
  await click('确认删除')
  expect(onDelete).toHaveBeenCalledExactlyOnceWith(example.id)
  expect(onSave).not.toHaveBeenCalled()
})

it('一千条词按页展示，切到末页、删除末页词条和切换筛选均保持可用', async () => {
  const words = Array.from({ length: 1001 }, (_, i) =>
    newWord({ ...example, id: `word-${i}`, term: `word-${i}` }),
  )
  const { click, update } = setup('vocab', words)
  expect(screen.getAllByRole('article')).toHaveLength(25)
  await click('下一页')
  expect(screen.getAllByRole('article')).toHaveLength(25)
  expect(screen.getByRole('button', { name: /^word-25 / })).toBeTruthy()
  await click('最后一页')
  expect(screen.getAllByRole('article')).toHaveLength(1)
  expect(screen.getByRole('button', { name: /^word-1000 / })).toBeTruthy()
  update(words.slice(0, 1000))
  expect(screen.getAllByRole('article')).toHaveLength(25)
  await click(/待补全/)
  expect(screen.getByText('暂无待补全的词条')).toBeTruthy()
  await click(/学习中/)
  expect(screen.getByRole('button', { name: /^word-0 / })).toBeTruthy()
})

it('阅读统计直接出现在复习页，进入词库后不再重复', () => {
  const word = newWord(example)
  const props = { words: [word], onSave: vi.fn(), onDelete: vi.fn() }
  const view = render(<LearningView mode="review" {...props} />)
  const stats = screen.getByRole('region', { name: '阅读统计' })
  expect(stats).toBeTruthy()
  expect(within(stats).getByText('今日 / 本周')).toBeTruthy()
  expect(within(stats).getByText('生词掌握进度')).toBeTruthy()
  view.rerender(<LearningView mode="vocab" {...props} />)
  expect(screen.queryByRole('region', { name: '阅读统计' })).toBeNull()
})

it('评分后的同位置连点无法标熟下一张卡，键盘可立即翻面', async () => {
  const current = newWord(example)
  const following = newWord({ ...example, id: 'walk', term: 'walk', sentence: 'We walk home.' })
  const { click, onSave, update } = setup('review', [current, following])
  await click('显示释义')
  const pointer = { detail: 1, clientX: 180, clientY: 268 }
  fireEvent.click(screen.getByRole('button', { name: /良好/ }), pointer)
  const [rated] = onSave.mock.calls[0]
  update([rated, following])
  fireEvent.click(screen.getByRole('button', { name: '标为熟词' }), pointer)
  expect(onSave).toHaveBeenCalledTimes(1)
  fireEvent.click(screen.getByRole('button', { name: '显示释义' }), { detail: 0 })
  expect(screen.getByRole('button', { name: /良好/ })).toBeTruthy()
})
