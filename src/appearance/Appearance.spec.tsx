// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { settings } from '../library/data'
import { Appearance } from './Appearance'

beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = true
    },
  })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', {
    configurable: true,
    value(this: HTMLDialogElement) {
      this.open = false
    },
  })
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

describe('Appearance OLED and nightImages', () => {
  it('includes OLED theme swatch and shows nightImages only on dark or oled themes', async () => {
    const change = vi.fn()
    const lightPrefs = settings.parse({ profile: 'en', theme: 'light' })
    const { rerender } = render(<Appearance prefs={lightPrefs} change={change} close={vi.fn()} />)

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '纯黑' }))
    expect(change).toHaveBeenCalledWith({ theme: 'oled' })
    expect(screen.queryByRole('group', { name: '夜间插图' })).toBeNull()

    rerender(
      <Appearance prefs={settings.parse({ profile: 'en', theme: 'dark' })} change={change} close={vi.fn()} />,
    )
    expect(screen.getByRole('group', { name: '夜间插图' })).toBeTruthy()
    expect(screen.getByRole('button', { name: '柔暗' }).getAttribute('aria-pressed')).toBe('true')

    rerender(
      <Appearance
        prefs={settings.parse({ profile: 'en', theme: 'oled', nightImages: 'dim' })}
        change={change}
        close={vi.fn()}
      />,
    )
    await user.click(screen.getByRole('button', { name: '反色' }))
    expect(change).toHaveBeenCalledWith({ nightImages: 'invert' })
  })
})
