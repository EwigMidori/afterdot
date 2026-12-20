// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { Welcome } from './Welcome'

afterEach(cleanup)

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
  expect(start).toHaveBeenCalledWith({ explanationLanguage: 'zh-Hans', profile: 'ja' }, 5)
})

it('offers Japanese with English explanations and keeps the selected Japanese level', async () => {
  const start = vi.fn()
  const user = userEvent.setup()
  render(<Welcome start={start} />)
  await user.click(screen.getByRole('button', { name: 'English' }))
  expect(screen.getByRole('button', { name: /Japanese/ }).getAttribute('aria-pressed')).toBe('true')
  expect(screen.queryByRole('button', { name: /英语/ })).toBeNull()
  await user.click(screen.getByRole('button', { name: 'N2' }))
  await user.click(screen.getByRole('button', { name: '简体中文' }))
  expect(screen.getByRole('button', { name: /日语/ }).getAttribute('aria-pressed')).toBe('true')
  await user.click(screen.getByRole('button', { name: 'English' }))
  expect(start).not.toHaveBeenCalled()
  await user.click(screen.getByRole('button', { name: 'Skip guide' }))
  expect(start).toHaveBeenCalledWith({ explanationLanguage: 'en', profile: 'ja' }, 4, true)
})
