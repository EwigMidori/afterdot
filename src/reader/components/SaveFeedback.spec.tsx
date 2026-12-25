// @vitest-environment jsdom
import { act, cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReadingStudyProvider } from '../../study/ReadingStudy'
import { Capture } from './Capture'
import { SelectionTools } from './SelectionTools'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('in-place save feedback', () => {
  it('triggers transient data-just-saved pulse on Capture after save and clears it', async () => {
    const save = vi.fn(async () => {})
    render(
      <ReadingStudyProvider words={[]} familiar={[]} save={save} report={vi.fn()}>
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
      </ReadingStudyProvider>,
    )

    const user = userEvent.setup()
    const button = screen.getByRole('button', { name: '收藏 quiet' })
    expect(button.getAttribute('data-just-saved')).toBeNull()

    await user.click(button)
    await waitFor(() => expect(button.getAttribute('data-just-saved')).toBe('true'))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })
    expect(button.getAttribute('data-just-saved')).toBeNull()
  })

  it('triggers transient data-just-saved pulse on SelectionTools save and suppresses it on failure', async () => {
    const saveOk = vi.fn(async () => {})
    render(
      <ReadingStudyProvider words={[]} familiar={[]} save={saveOk} report={vi.fn()}>
        <SelectionTools
          text="quiet morning"
          sentence="A quiet morning."
          bookTitle="Book"
          select={vi.fn()}
          close={vi.fn()}
        />
      </ReadingStudyProvider>,
    )

    const user = userEvent.setup()
    const saveBtn = screen.getByRole('button', { name: '收藏' })
    await user.click(saveBtn)
    await waitFor(() => expect(saveBtn.getAttribute('data-just-saved')).toBe('true'))
    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 420))
    })
    expect(saveBtn.getAttribute('data-just-saved')).toBeNull()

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
