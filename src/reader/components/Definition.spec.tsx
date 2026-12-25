// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { dictionaryQuery } from '../../language/lib/resources'
import { Definition } from './Definition'

const { captureProps } = vi.hoisted(() => ({ captureProps: vi.fn() }))
vi.mock('./Capture', () => ({
  Capture: (props: unknown) => {
    captureProps(props)
    return null
  },
}))

afterEach(() => {
  cleanup()
  captureProps.mockReset()
})

const expression = {
  term: 'the arrangement',
  bookTitle: 'Pride',
  sentence: 'She disliked the arrangement at once.',
  translation: '她立刻就对这个安排感到不满。',
  lemma: 'arrangement',
  reading: '',
  meaning: '安排；约定',
}

it('renders quiet reference note below gloss without polluting captured meaning or adding buttons', () => {
  const { container } = render(
    <Definition
      language="en"
      expression={expression}
      reference="指上文班纳特先生答应中午派马车来的约定。"
      dictionary={null}
      loading={false}
    />,
  )
  expect(screen.getByText('安排；约定')).toBeTruthy()
  expect(screen.getByText('此处指代：指上文班纳特先生答应中午派马车来的约定。')).toBeTruthy()
  expect(container.querySelectorAll('button')).toHaveLength(0)
  expect(captureProps).toHaveBeenCalledWith(
    expect.objectContaining({
      expression: expect.objectContaining({ meaning: '安排；约定' }),
    }),
  )
  expect(JSON.stringify(captureProps.mock.calls[0][0])).not.toContain('指上文')
})

it('omits reference note cleanly when reference is empty or absent (legacy cache)', () => {
  render(<Definition language="en" expression={expression} dictionary={null} loading={false} />)
  expect(screen.getByText('安排；约定')).toBeTruthy()
  expect(screen.queryByText(/此处指代|Refers to/)).toBeNull()
})

it('offers a fixed phrase chip that switches to the phrase card and back to the word', async () => {
  const phrase = "make up one's mind"
  const client = new QueryClient()
  client.setQueryData(dictionaryQuery(client, 'en', phrase).queryKey, {
    lemma: phrase,
    pronunciation: '',
    senses: ['下决心'],
    level: 3,
  })
  const phraseContext = {
    ...expression,
    term: 'her',
    sentence: 'She made up her mind.',
    meaning: '她的',
    lemma: 'her',
  }
  render(
    <QueryClientProvider client={client}>
      <Definition
        language="en"
        expression={phraseContext}
        dictionary={{ lemma: 'her', pronunciation: '', senses: ['她的'], level: 1 }}
        loading={false}
      />
    </QueryClientProvider>,
  )
  expect(screen.getByRole('heading', { level: 2, name: 'her' })).toBeTruthy()
  expect(screen.getByText('她的')).toBeTruthy()
  const chip = screen.getByRole('button', { name: new RegExp(phrase) })
  expect(chip.textContent).toMatch(/固定搭配|Phrase/)
  await userEvent.click(chip)
  expect(screen.getByRole('heading', { level: 2, name: phrase })).toBeTruthy()
  expect(screen.getByText('下决心')).toBeTruthy()
  expect(captureProps).toHaveBeenLastCalledWith(
    expect.objectContaining({
      expression: expect.objectContaining({ term: phrase, meaning: '下决心' }),
    }),
  )
  const back = screen.getByRole('button', { name: /her/ })
  await userEvent.click(back)
  expect(screen.getByRole('heading', { level: 2, name: 'her' })).toBeTruthy()
  expect(screen.getByRole('button', { name: new RegExp(phrase) })).toBeTruthy()
})
