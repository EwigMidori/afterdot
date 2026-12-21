// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { Appearance } from '../appearance/Appearance'
import type { Preferences } from '../library/data'
import { studySettings } from './courses'
import { LearningSettings } from './LearningSettings'
import { languageLevels } from './lib/resources'

const initial: Preferences = {
  furigana: 'off',
  readingTint: 'off',
  profile: 'en',
  explanationLanguage: 'zh-Hans',
  study: studySettings.parse({}),
  pure: false,
  mode: 'grid',
  columns: 3,
  online: true,
  fontSize: 20,
  theme: 'light',
  flow: 'paginated',
}
beforeEach(() => {
  const prototype = HTMLDialogElement.prototype
  const previous = Object.getOwnPropertyDescriptors(prototype)
  Object.defineProperties(prototype, {
    showModal: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = true
      },
    },
    close: {
      configurable: true,
      value(this: HTMLDialogElement) {
        this.open = false
      },
    },
  })
  return () => {
    cleanup()
    for (const key of ['showModal', 'close'] as const) {
      if (previous[key]) Object.defineProperty(prototype, key, previous[key])
      else Reflect.deleteProperty(prototype, key)
    }
  }
})

afterEach(() => {
  vi.restoreAllMocks()
})

it('切换基础水平与自动转熟，只修改当前语言', async () => {
  const user = userEvent.setup()
  const change = vi.fn()
  const client = new QueryClient()
  const props = { change, close: vi.fn(), saveFamiliar: vi.fn(), familiar: [], prefs: initial }
  render(
    <QueryClientProvider client={client}>
      <LearningSettings {...props} />
    </QueryClientProvider>,
  )
  await user.click(screen.getByRole('button', { name: '六级' }))
  expect(change).toHaveBeenLastCalledWith({
    study: { en: { level: 4, automatic: false }, ja: { level: 3, automatic: false } },
  })
  await user.click(screen.getByRole('switch', { name: '自动转为熟词' }))
  expect(change).toHaveBeenLastCalledWith({
    study: { en: { level: 3, automatic: true }, ja: { level: 3, automatic: false } },
  })
  client.clear()
})

function Settings({ save }: { save: (words: string[]) => void }) {
  const [known, setKnown] = useState<string[]>([])
  return (
    <LearningSettings
      prefs={initial}
      familiar={known}
      change={vi.fn()}
      close={vi.fn()}
      saveFamiliar={async (words) => {
        save(words)
        setKnown(words)
      }}
    />
  )
}

it('熟词去重后仅保存一次，清空需要单独确认', async () => {
  const user = userEvent.setup()
  const client = new QueryClient()
  const save = vi.fn()
  client.setQueryData(languageLevels('en').queryKey, new Map([['running', { lemma: 'run', level: 1 }]]))
  render(
    <QueryClientProvider client={client}>
      <Settings save={save} />
    </QueryClientProvider>,
  )
  const button = (name: string) => screen.getByRole('button', { name })
  for (let i = 0; i < 2; i++) {
    await user.click(button('导入熟词'))
    await user.type(screen.getByRole('textbox', { name: '粘贴熟词' }), 'RUN, running')
    await user.click(button('确认导入'))
    await waitFor(() => expect(button('清空')).toBeDefined())
  }
  expect(save).toHaveBeenCalledExactlyOnceWith(['run'])
  await user.click(button('清空'))
  await user.click(button('取消'))
  expect(save).toHaveBeenCalledTimes(1)
  await user.click(button('清空'))
  await user.click(button('确认清空'))
  await waitFor(() => expect(save).toHaveBeenLastCalledWith([]))
  client.clear()
})

it('阅读设置能关闭主动提示', async () => {
  const user = userEvent.setup()
  const change = vi.fn()
  render(<Appearance prefs={initial} change={change} close={vi.fn()} />)
  await user.click(screen.getByRole('button', { name: '阅读方式' }))
  await user.click(screen.getByRole('switch', { name: '纯净阅读' }))
  expect(change).toHaveBeenCalledWith({ pure: true })
})
