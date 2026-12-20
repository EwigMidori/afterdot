// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type { Word } from './word'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

it('英语界面用英语收藏日语词条、评分并在词库查看记录', async () => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) =>
      key === 'prefs' ? JSON.stringify({ profile: 'ja', explanationLanguage: 'en' }) : null,
  })
  const { collection } = await import('../study/collection')
  const { LearningView } = await import('./LearningView')
  const captured: Word[] = []
  const session = () =>
    collection(captured, {
      createId: () => 'read',
      report: vi.fn(),
      save: async (word) => {
        captured.push(word)
      },
    })
  const expression = {
    term: '読む',
    sentence: '本を読む。',
    bookTitle: 'Sample',
    meaning: 'read',
    translation: 'I read a book.',
  }
  await session().collect(expression)
  expect(captured[0].explanationLanguage).toBe('en')
  expect(session().status({ ...expression, meaning: 'read; peruse' })).toBe('collected')

  const user = userEvent.setup()
  const onSave = vi.fn<(word: Word) => void>()
  const view = render(<LearningView mode="review" words={captured} onSave={onSave} onDelete={vi.fn()} />)
  await user.click(screen.getByRole('button', { name: 'Show definition' }))
  expect(screen.getByText(expression.translation)).toBeTruthy()
  await user.click(screen.getByRole('button', { name: /^Good/ }))
  const [reviewed] = onSave.mock.calls[0]
  expect(reviewed.explanationLanguage).toBe('en')
  expect(reviewed.history?.[0]?.grade).toBe('good')
  view.rerender(<LearningView mode="vocab" words={[reviewed]} onSave={onSave} onDelete={vi.fn()} />)
  await user.click(screen.getByRole('button', { name: '読む read' }))
  await user.click(screen.getByText(/Review history/))
  expect(await screen.findByText(/Next review/)).toBeTruthy()
})
