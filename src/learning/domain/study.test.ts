import { expect, it } from 'vitest'
import type { MemoryState, Scheduler } from './scheduler'
import { createStudy } from './study'

const capture = {
  id: 'want',
  term: 'want',
  bookTitle: 'Reader',
  meaning: '需要',
  sentence: 'I want tea.',
  translation: '我想喝茶。',
}
const now = new Date('2026-12-19T15:00:00Z')
const initial: MemoryState = {
  version: 1,
  due: now,
  status: 'new',
  difficulty: 0,
  stability: 0,
  repetitions: 0,
  successes: 0,
  engine: { type: 'test' },
}

it('学习规则可注入独立调度器，预览和评分在转熟临界值采用相同判断', () => {
  const resumed: MemoryState = {
    ...initial,
    status: 'review',
    successes: 4,
    repetitions: 4,
    stability: 85,
    difficulty: 2,
  }
  const next: MemoryState = {
    ...resumed,
    successes: 5,
    repetitions: 5,
    due: new Date(now.getTime() + 90 * 86400000),
    stability: 90,
  }
  const choices = {
    again: { ...next, successes: 4 },
    hard: { ...next, stability: 89.99 },
    good: next,
    easy: { ...next, stability: 115 },
  }
  const scheduler: Scheduler = {
    create: () => initial,
    preview: () => choices,
    apply: (_, grade) => choices[grade],
  }
  const study = createStudy(scheduler, () => now.getTime())
  const seed = study.newWord(capture)
  expect(seed.memory).toBe(initial)
  const word = { ...seed, memory: resumed }
  expect(study.preview(word, now.getTime(), true).map((option) => option.mastered)).toEqual([
    false,
    false,
    true,
    true,
  ])
  for (const { grade, mastered } of study.preview(word, now.getTime(), true)) {
    const after = study.rate(word, grade, now.getTime(), true)
    expect(after.status).toBe(mastered ? 'known' : 'learning')
    expect(after.history?.length).toBe(1)
    expect(after.memory).toBe(choices[grade])
  }
})
