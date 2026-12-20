// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { LearningView } from './LearningView'
import { type Word, wordSchema } from './schema'
import { newWord } from './word'

const text = 'On winter mornings, I take a bus to the orchard.'
const source = { id: '1', term: text, sentence: text, translation: '', bookTitle: 'My Orchard', meaning: '' }
const legacy = wordSchema.parse({ ...source, status: 'pending', created: 1 })
afterEach(cleanup)

it('旧版待补全整句仅显示一次，录入译文加入复习，翻面只显示一次译文', async () => {
  const user = userEvent.setup()
  const onSave = vi.fn<(word: Word) => void>()
  const view = (mode: 'vocab' | 'review', word: Word) => (
    <LearningView mode={mode} words={[word]} onSave={onSave} onDelete={vi.fn()} />
  )
  const { container, rerender } = render(view('vocab', legacy))
  const click = (name: string | RegExp) => user.click(screen.getByRole('button', { name }))
  expect(screen.getAllByText(text)).toHaveLength(1)
  await click(text)
  expect(screen.getAllByText(text)).toHaveLength(1)
  expect(screen.getByText('My Orchard')).toBeTruthy()
  expect(container.querySelector('mark')).toBeNull()
  expect(screen.getByRole('button', { name: '标为已掌握' })).toBeTruthy()
  const translation = '冬天的早晨，我坐公交车去果园。'
  await user.type(screen.getByRole('textbox', { name: '译文' }), translation)
  await click('保存并加入复习')
  const [saved] = onSave.mock.calls[0]
  expect(saved.meaning).toBe(translation)
  rerender(view('review', saved))
  expect(screen.getAllByText(text)).toHaveLength(1)
  expect(container.querySelector('mark')).toBeNull()
  expect(screen.queryByText(translation)).toBeNull()
  await click('显示译文')
  expect(screen.getAllByText(translation)).toHaveLength(1)
  await click(/^良好/)
  const [reviewed] = onSave.mock.calls[1]
  expect(reviewed.history?.[0].grade).toBe('good')
  rerender(view('vocab', reviewed))
  await click(/^On winter mornings/)
  expect(screen.queryByText(translation, { selector: 'p' })).toBeNull()
  const field = screen.getByRole('textbox', { name: '译文' })
  await user.clear(field)
  await user.type(field, '冬日清晨，我乘公交去果园。')
  await click('保存译文')
  expect(onSave.mock.calls[2][0].history).toEqual(reviewed.history)
}, 15000)

it('选取整句时忽略末尾标点与多余空格，原句中的词组保留语境和熟词操作', async () => {
  const user = userEvent.setup()
  const sentence = newWord({ ...source, term: 'On  winter mornings, I take a bus to the orchard' })
  const phrase = newWord({ ...source, id: '2', term: 'take a bus', kind: 'word' })
  const { container } = render(
    <LearningView mode="vocab" words={[sentence, phrase]} onSave={vi.fn()} onDelete={vi.fn()} />,
  )
  await user.click(screen.getByRole('button', { name: text }))
  expect(screen.getByLabelText('译文')).toBeTruthy()
  expect(container.querySelector('mark')).toBeNull()
  await user.click(screen.getByRole('button', { name: /^take a bus/ }))
  expect(screen.getByText('take a bus', { selector: 'mark' })).toBeTruthy()
  expect(screen.getByLabelText('释义')).toBeTruthy()
  expect(screen.getByRole('button', { name: '标为熟词' })).toBeTruthy()
})
