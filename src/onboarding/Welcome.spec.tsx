// @vitest-environment jsdom
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { Welcome } from './Welcome'

it('creates the chosen language profile only on confirmation', async () => {
  const start = vi.fn()
  const user = userEvent.setup()
  render(<Welcome start={start} />)
  expect(screen.getByRole('button', { name: '四级' }).getAttribute('aria-pressed')).toBe('true')
  await user.click(screen.getByRole('button', { name: '六级' }))
  await user.click(screen.getByRole('button', { name: /日语/ }))
  expect(screen.getByRole('button', { name: 'N3' }).getAttribute('aria-pressed')).toBe('true')
  await user.click(screen.getByRole('button', { name: 'N1' }))
  await user.click(screen.getByRole('button', { name: /英语/ }))
  expect(screen.getByRole('button', { name: '六级' }).getAttribute('aria-pressed')).toBe('true')
  await user.click(screen.getByRole('button', { name: /日语/ }))
  expect(start).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: '开始阅读' }))
  expect(start).toHaveBeenCalledWith('ja', 5)
})
