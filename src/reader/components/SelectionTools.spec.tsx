// @vitest-environment jsdom
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { ReadingStudyProvider } from '../../study/ReadingStudy'
import { SelectionTools } from './SelectionTools'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

function renderTools(
  text: string,
  extra: { save?: () => Promise<void>; extraAction?: React.ReactNode } = {},
) {
  const select = vi.fn()
  const close = vi.fn()
  const save = extra.save ?? vi.fn(async () => {})
  render(
    <ReadingStudyProvider words={[]} familiar={[]} save={save} report={vi.fn()}>
      <SelectionTools
        text={text}
        sentence="Sample sentence."
        bookTitle="Book"
        select={select}
        close={close}
        extraAction={extra.extraAction}
      />
    </ReadingStudyProvider>,
  )
  return { select, close, save }
}

describe('SelectionTools', () => {
  it('renders lookup, sentence action, save, copy, extraAction, and close without extension arrows', async () => {
    const { select, close, save } = renderTools('quiet morning', {
      extraAction: <button type="button">分享卡片</button>,
    })

    expect(screen.queryByRole('button', { name: /上一页续选|下一页续选/ })).toBeNull()
    expect(screen.getByRole('button', { name: '分享卡片' })).toBeTruthy()

    const user = userEvent.setup()
    const writeText = vi.fn(async () => {})
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    })
    await user.click(screen.getByRole('button', { name: '查词' }))
    expect(select).toHaveBeenCalledWith('word')

    await user.click(screen.getByRole('button', { name: '收藏' }))
    await waitFor(() => expect(save).toHaveBeenCalledTimes(1))

    await user.click(screen.getByRole('button', { name: '复制' }))
    expect(writeText).toHaveBeenCalledWith('quiet morning')
    await screen.findByRole('button', { name: '已复制' })

    await user.click(screen.getByRole('button', { name: '取消选文' }))
    expect(close).toHaveBeenCalledTimes(1)
  })

  it('hides word lookup when selection exceeds 320 characters', () => {
    renderTools('a'.repeat(321))
    expect(screen.queryByRole('button', { name: '查词' })).toBeNull()
    expect(screen.getByRole('button', { name: '收藏' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '复制' })).toBeTruthy()
  })

  it('does not report copied when clipboard API is unavailable or fails, and catches save rejection', async () => {
    const save = vi.fn(async () => {
      throw new Error('storage full')
    })
    renderTools('quiet morning', { save })

    const user = userEvent.setup()
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: undefined,
    })
    await user.click(screen.getByRole('button', { name: '复制' }))
    expect(screen.queryByRole('button', { name: '已复制' })).toBeNull()
    expect(screen.getByRole('button', { name: '复制' })).toBeTruthy()

    const saveButton = screen.getByRole('button', { name: '收藏' }) as HTMLButtonElement
    await user.click(saveButton)
    await waitFor(() => {
      expect(save).toHaveBeenCalledTimes(1)
      expect(saveButton.disabled).toBe(false)
    })
    expect(screen.queryByRole('button', { name: '已收藏' })).toBeNull()
  })
})
