// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { upsertWord, type Word } from '../../learning/word'
import { ReadingStudyProvider } from '../../study/ReadingStudy'
import { Capture } from './Capture'
import { SelectionTools } from './SelectionTools'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

function StatefulStudy({ children }: { children: React.ReactNode }) {
  const [words, setWords] = useState<Word[]>([])
  return (
    <ReadingStudyProvider
      words={words}
      familiar={[]}
      save={async (word) => setWords((prev) => upsertWord(prev, word))}
      remove={async (id) => setWords((prev) => prev.filter((item) => item.id !== id))}
      report={vi.fn()}
    >
      {children}
    </ReadingStudyProvider>
  )
}

describe('in-place save and uncollect feedback', () => {
  it('supports collect -> in-place uncollect -> re-collect on Capture', async () => {
    render(
      <StatefulStudy>
        <Capture
          expression={{
            kind: 'word',
            term: 'quiet',
            sentence: 'A quiet room.',
            bookTitle: 'Book',
            meaning: '安静的',
            translation: '',
          }}
        />
      </StatefulStudy>,
    )

    const user = userEvent.setup()
    const saveBtn = screen.getByRole('button', { name: '收藏 quiet' })
    await user.click(saveBtn)
    await waitFor(() => {
      expect(saveBtn.getAttribute('data-saved')).toBe('true')
      expect(saveBtn.getAttribute('data-just-saved')).toBe('true')
    })

    // Tap again to remove in place.
    await user.click(screen.getByRole('button', { name: /已收藏 quiet/ }))
    await waitFor(() => {
      expect(saveBtn.getAttribute('data-saved')).toBe('false')
      expect(saveBtn.getAttribute('data-feedback')).toBe('removed')
    })

    // Re-collect seamlessly.
    await user.click(screen.getByRole('button', { name: '收藏 quiet' }))
    await waitFor(() => expect(saveBtn.getAttribute('data-saved')).toBe('true'))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })
    expect(saveBtn.getAttribute('data-just-saved')).toBeNull()
  })

  it('supports collect -> in-place uncollect -> re-collect on SelectionTools and suppresses feedback on failure', async () => {
    render(
      <StatefulStudy>
        <SelectionTools
          text="quiet morning"
          sentence="A quiet morning."
          bookTitle="Book"
          select={vi.fn()}
          close={vi.fn()}
        />
      </StatefulStudy>,
    )

    const user = userEvent.setup()
    const saveBtn = screen.getByRole('button', { name: '收藏' })
    await user.click(saveBtn)
    await waitFor(() => {
      expect(saveBtn.getAttribute('data-saved')).toBe('true')
      expect(saveBtn.getAttribute('data-just-saved')).toBe('true')
    })

    await user.click(screen.getByRole('button', { name: /已收藏/ }))
    await waitFor(() => {
      expect(saveBtn.getAttribute('data-saved')).toBeNull()
      expect(saveBtn.getAttribute('data-feedback')).toBe('removed')
    })

    await user.click(screen.getByRole('button', { name: '收藏' }))
    await waitFor(() => expect(saveBtn.getAttribute('data-saved')).toBe('true'))

    cleanup()
    const saveFail = vi.fn(async () => {
      throw new Error('disk full')
    })
    render(
      <ReadingStudyProvider words={[]} familiar={[]} save={saveFail} report={vi.fn()}>
        <SelectionTools
          text="quiet evening"
          sentence="A quiet evening."
          bookTitle="Book"
          select={vi.fn()}
          close={vi.fn()}
        />
      </ReadingStudyProvider>,
    )
    const failBtn = screen.getByRole('button', { name: '收藏' })
    await user.click(failBtn)
    await waitFor(() => expect(saveFail).toHaveBeenCalledTimes(1))
    expect(failBtn.getAttribute('data-just-saved')).toBeNull()
  })
})
