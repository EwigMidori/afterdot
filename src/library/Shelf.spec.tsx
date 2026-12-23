// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type Book, settings } from './data'
import { Shelf } from './Shelf'

afterEach(() => {
  cleanup()
})

const books: Book[] = [
  {
    id: 'alice',
    title: 'Alice’s Adventures in Wonderland',
    author: 'Lewis Carroll',
    profile: 'en',
    sample: 'alice',
    edition: 'complete',
    format: 'txt',
    progress: 0,
    cfi: '',
    bookmarks: [],
    chapters: 12,
  },
  {
    id: 'gatsby',
    title: 'The Great Gatsby',
    author: 'F. Scott Fitzgerald',
    profile: 'en',
    sample: 'gatsby',
    format: 'txt',
    progress: 0,
    cfi: '',
    bookmarks: [],
  },
]

describe('Shelf excerpt badges', () => {
  it('shows 精选试读 on non-full sample books and keeps full classics clean', () => {
    render(
      <Shelf
        editShelf={vi.fn()}
        switchLanguage={vi.fn()}
        books={books}
        open={vi.fn()}
        add={async () => {}}
        remove={vi.fn()}
        restoreClassic={vi.fn()}
        prefs={settings.parse({ profile: 'en' })}
        change={vi.fn()}
      />,
    )

    const aliceCard = screen.getByRole('button', { name: /^Alice’s Adventures in Wonderland/ })
    const gatsbyCard = screen.getByRole('button', { name: /^The Great Gatsby/ })
    expect(within(aliceCard).queryByText('精选试读')).toBeNull()
    expect(within(gatsbyCard).getByText('精选试读')).toBeTruthy()
  })
})
