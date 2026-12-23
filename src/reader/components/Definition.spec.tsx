// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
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
