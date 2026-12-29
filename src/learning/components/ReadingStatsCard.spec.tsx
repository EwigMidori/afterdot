// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ReadingActivity } from '../../library/storage/activity'
import { newWord } from '../word'
import { ReadingStatsCard } from './ReadingStatsCard'
import { WordDetails } from './WordDetails'

beforeEach(() => {
  const store = new Map<string, string>()
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => void store.set(key, value),
    removeItem: (key: string) => void store.delete(key),
    clear: () => store.clear(),
  })
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const today = '2026-12-23'
const activity: ReadingActivity = [
  { deviceId: 'dev-a', date: '2026-12-22', seconds: 1800, enWords: 600, jaChars: 0 },
  { deviceId: 'dev-a', date: '2026-12-23', seconds: 1200, enWords: 520, jaChars: 0 },
]

const sampleWords = [
  newWord({
    id: 'w1',
    term: 'serene',
    meaning: '平静',
    sentence: 'A serene morning.',
    bookTitle: 'Book',
    translation: '',
    explanationLanguage: 'zh-Hans',
    kind: 'word',
  }),
  {
    ...newWord({
      id: 'w2',
      term: 'quiet',
      meaning: '安静',
      sentence: 'A quiet room.',
      bookTitle: 'Book',
      translation: '',
      explanationLanguage: 'zh-Hans',
      kind: 'word',
    }),
    status: 'known' as const,
  },
]

describe('ReadingStatsCard', () => {
  it('renders compact core metrics by default and reveals the 90-day heatmap on demand', async () => {
    render(<ReadingStatsCard words={sampleWords} profile="en" activity={activity} today={today} />)
    expect(screen.getByText('20 分钟')).toBeTruthy()
    expect(screen.getByText('本周 50 分钟')).toBeTruthy()
    expect(screen.getByText('1,120')).toBeTruthy()
    expect(screen.getByText('学习中 1 · 已掌握 1（50%）')).toBeTruthy()
    expect(screen.queryByRole('img', { name: '近 90 天阅读热力图' })).toBeNull()
    expect(screen.queryByText(/今日已达标|今日进行中/)).toBeNull()

    const user = userEvent.setup()
    const toggle = screen.getByRole('button', { name: '近 90 天' })
    expect(toggle.getAttribute('aria-expanded')).toBe('false')
    await user.click(toggle)
    expect(toggle.getAttribute('aria-expanded')).toBe('true')
    const heatmap = screen.getByRole('img', { name: '近 90 天阅读热力图' })
    expect(heatmap.querySelectorAll('.reading-heat-cell')).toHaveLength(90)
    await user.click(toggle)
    expect(screen.queryByRole('img', { name: '近 90 天阅读热力图' })).toBeNull()
  })

  it('shows silent goal ring and streak when enabled and marks met state softly', async () => {
    const onChangeDailyGoal = vi.fn()
    const { rerender } = render(
      <ReadingStatsCard
        words={sampleWords}
        profile="en"
        activity={activity}
        today={today}
        dailyGoal={{ enabled: true, mode: 'minutes', target: 15 }}
        onChangeDailyGoal={onChangeDailyGoal}
      />,
    )
    expect(screen.getByText('20 / 15 分钟')).toBeTruthy()
    expect(screen.getByText(/今日已达标/)).toBeTruthy()
    expect(screen.getByText(/连续 2 天/)).toBeTruthy()

    rerender(
      <ReadingStatsCard
        words={sampleWords}
        profile="en"
        activity={activity}
        today={today}
        dailyGoal={{ enabled: true, mode: 'words', target: 1000 }}
        onChangeDailyGoal={onChangeDailyGoal}
      />,
    )
    expect(screen.getByText('520 / 1000 词')).toBeTruthy()
    expect(screen.getByText(/今日进行中/)).toBeTruthy()

    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '每日目标' }))
    await user.click(screen.getByRole('button', { name: '关闭' }))
    expect(onChangeDailyGoal).toHaveBeenCalledWith({ enabled: false, mode: 'words', target: 1000 })
  })
})

describe('WordDetails share card entry', () => {
  it('shows 分享卡片 button only on sentence entries when handler is provided', async () => {
    const onShareCard = vi.fn()
    const sentenceWord = newWord({
      id: 's1',
      term: 'Stay hungry.',
      meaning: '保持饥饿。',
      sentence: 'Stay hungry.',
      bookTitle: 'Speech',
      translation: '保持饥饿。',
      explanationLanguage: 'zh-Hans',
      kind: 'sentence',
    })
    const { rerender } = render(<WordDetails word={sampleWords[0]} onShareCard={onShareCard} />)
    expect(screen.queryByRole('button', { name: '分享卡片' })).toBeNull()

    rerender(<WordDetails word={sentenceWord} onShareCard={onShareCard} />)
    const user = userEvent.setup()
    await user.click(screen.getByRole('button', { name: '分享卡片' }))
    expect(onShareCard).toHaveBeenCalledTimes(1)
  })
})
