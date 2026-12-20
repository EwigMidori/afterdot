import { expect, it } from 'vitest'
import { defineWord, dueCount, newWord, preview, rate, reviewQueue, reviewTime, toggleKnown } from './word'

const now = Date.UTC(2026, 11, 19)
const sample = {
  id: 'footsteps',
  term: '足音',
  sentence: '足音が聞こえた。',
  bookTitle: '短編',
  translation: '听见了脚步声。',
  meaning: '脚步声',
}

it('留空的释义只保存在词库，补全后才到期', () => {
  const pending = newWord({ ...sample, meaning: '  ' }, now)
  expect(pending.status).toBe('pending')
  expect(pending.memory).toBeUndefined()
  expect(dueCount([pending], now)).toBe(0)
  expect(() => defineWord(pending, '  ', now)).toThrow()
  expect(() => rate(pending, 'good', now)).toThrow()

  const ready = defineWord(pending, ' 脚步声 ', now + 8000)
  expect(ready.meaning).toBe(sample.meaning)
  expect(dueCount([ready], now)).toBe(0)
  expect(dueCount([ready], now + 8000)).toBe(1)
})

it('转熟、重新学习和修改释义均保留调度记录', () => {
  const reviewed = rate(newWord(sample, now), 'good', now)
  const known = toggleKnown(reviewed, now)
  expect(dueCount([known], reviewTime(reviewed))).toBe(0)
  expect(() => rate(known, 'good', reviewTime(reviewed))).toThrow()
  const resumed = toggleKnown(defineWord(known, '脚步声响', now), now)
  expect(resumed.memory).toEqual(reviewed.memory)
  expect(resumed.meaning).toBe('脚步声响')
  expect(dueCount([resumed], reviewTime(reviewed))).toBe(1)
})

it('预览和评分结果相同，评级保持原卡的独立性', () => {
  const word = newWord(sample, now)
  const choices = preview(word, now)
  expect(choices).toHaveLength(4)
  for (const { grade, delay } of choices) {
    const rated = rate(structuredClone(word), grade, now)
    expect(delay).toBeGreaterThan(0)
    expect(reviewTime(rated)).toBe(now + delay)
    expect(rated.memory?.repetitions).toBe(1)
    expect(() => rate(rated, grade, now)).toThrow()
  }
  expect(word.memory?.repetitions).toBe(0)
})

it('仅在已开启自动转熟且累计五次成功、稳定性至少九十天后停止调度', () => {
  let mature = newWord(sample, now)
  for (let i = 0; i < 4; i++) mature = rate(mature, 'easy', reviewTime(mature), true)
  expect(mature.memory?.stability).toBeGreaterThanOrEqual(90)
  expect(mature.status).toBe('learning')
  const manual = rate(mature, 'good', reviewTime(mature))
  expect(manual.status).toBe('learning')
  const known = rate(mature, 'good', reviewTime(mature), true)
  expect(known.status).toBe('known')
  expect(known.history).toHaveLength(5)
  expect(dueCount([known], Number.MAX_SAFE_INTEGER)).toBe(0)
  expect(toggleKnown(known).history).toEqual(known.history)
  let hard = newWord(sample, now)
  for (let i = 0; i < 5; i++) hard = rate(hard, 'hard', reviewTime(hard), true)
  expect(hard.memory?.stability).toBeLessThan(90)
  expect(hard.status).toBe('learning')
})

it('重来记录保留在历史中、排除在自动转熟次数之外', () => {
  let word = rate(newWord(sample, now), 'again', now, true)
  for (let i = 0; i < 4; i++) word = rate(word, 'easy', reviewTime(word), true)
  expect(word.history).toHaveLength(5)
  expect(word.status).toBe('learning')
  expect(word.history?.[0]?.grade).toBe('again')
})
it('同到期时间优先保留当前卡，切换词库后新到期更早的卡优先', () => {
  const first = newWord(sample, now)
  const tied = newWord({ ...sample, id: 'tied' }, now)
  const older = newWord({ ...sample, id: 'older' }, now - 1)
  const future = newWord({ ...sample, id: 'later' }, now + 1000)
  const pending = newWord({ ...sample, id: 'pending', meaning: '' }, now)
  expect(reviewQueue([tied, first, pending, future], now, first.id)).toEqual({
    current: first,
    remaining: 2,
    nextDue: now + 1000,
  })
  expect(reviewQueue([tied, first, older, pending, future], now, first.id).current).toEqual(older)
})
