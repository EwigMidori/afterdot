// @vitest-environment node
import 'fake-indexeddb/auto'
import { deleteDB } from 'idb'
import { beforeEach, expect, it } from 'vitest'
import {
  appendReadingActivity,
  MAX_DAILY_EN_WORDS,
  MAX_DAILY_JA_CHARS,
  MAX_DAILY_SECONDS,
  mergeReadingActivity,
  type ReadingActivity,
  readingActivitySchema,
  readReadingActivity,
  recordReadingActivity,
  sameReadingActivity,
  summarizeDailyReading,
  summarizeReadingTotals,
  writeReadingActivity,
} from '../data'

beforeEach(async () => {
  await deleteDB('afterdot-reading-activity')
})

it('merges concurrent multi-device reading by summing across devices and taking per-field max per device', () => {
  const deviceA: ReadingActivity = [
    { deviceId: 'mac-1', date: '2026-12-20', seconds: 900, enWords: 1200, jaChars: 0 },
    { deviceId: 'mac-1', date: '2026-12-21', seconds: 300, enWords: 400, jaChars: 500 },
  ]
  const deviceB: ReadingActivity = [
    { deviceId: 'ios-1', date: '2026-12-20', seconds: 600, enWords: 800, jaChars: 1500 },
    { deviceId: 'mac-1', date: '2026-12-20', seconds: 1200, enWords: 1000, jaChars: 200 },
  ]
  const deviceC: ReadingActivity = [
    { deviceId: 'win-1', date: '2026-12-20', seconds: 450, enWords: 0, jaChars: 900 },
    { deviceId: 'ios-1', date: '2026-12-20', seconds: 700, enWords: 800, jaChars: 1200 },
  ]

  const mergedAB = mergeReadingActivity(deviceA, deviceB)
  expect(mergedAB).toEqual([
    { deviceId: 'ios-1', date: '2026-12-20', seconds: 600, enWords: 800, jaChars: 1500 },
    { deviceId: 'mac-1', date: '2026-12-20', seconds: 1200, enWords: 1200, jaChars: 200 },
    { deviceId: 'mac-1', date: '2026-12-21', seconds: 300, enWords: 400, jaChars: 500 },
  ])

  // Daily summary sums distinct devices on the same day without double counting.
  expect(summarizeDailyReading(mergedAB)).toEqual([
    { date: '2026-12-20', seconds: 1800, enWords: 2000, jaChars: 1700 },
    { date: '2026-12-21', seconds: 300, enWords: 400, jaChars: 500 },
  ])
  expect(summarizeReadingTotals(mergedAB, { from: '2026-12-20', to: '2026-12-20' })).toEqual({
    days: 1,
    seconds: 1800,
    enWords: 2000,
    jaChars: 1700,
  })

  // CRDT laws: commutativity, associativity, and idempotency.
  expect(mergeReadingActivity(deviceB, deviceA)).toEqual(mergedAB)
  expect(mergeReadingActivity(mergedAB, mergedAB)).toEqual(mergedAB)
  expect(mergeReadingActivity(mergedAB, deviceA)).toEqual(mergedAB)
  expect(mergeReadingActivity(mergeReadingActivity(deviceA, deviceB), deviceC)).toEqual(
    mergeReadingActivity(deviceA, mergeReadingActivity(deviceB, deviceC)),
  )
  expect(sameReadingActivity(undefined, [])).toBe(true)
  expect(sameReadingActivity(mergedAB, [...mergedAB].reverse())).toBe(true)
})

it('rejects dirty, negative, out-of-bounds, duplicate, and invalid-date activity records', () => {
  const valid = { deviceId: 'dev-1', date: '2026-12-23', seconds: 60, enWords: 100, jaChars: 0 }
  const invalidPayloads: unknown[] = [
    [{ ...valid, seconds: -1 }],
    [{ ...valid, seconds: 12.5 }],
    [{ ...valid, seconds: Number.NaN }],
    [{ ...valid, seconds: MAX_DAILY_SECONDS + 1 }],
    [{ ...valid, enWords: MAX_DAILY_EN_WORDS + 1 }],
    [{ ...valid, jaChars: MAX_DAILY_JA_CHARS + 1 }],
    [{ ...valid, date: '2026-02-30' }],
    [{ ...valid, date: '2026-13-01' }],
    [{ ...valid, date: '2026/12/23' }],
    [{ ...valid, deviceId: '__proto__' }],
    [{ ...valid, deviceId: 'bad device' }],
    [{ ...valid, extra: 1 }],
    [valid, { ...valid, seconds: 120 }],
  ]
  for (const payload of invalidPayloads) {
    expect(() => readingActivitySchema.parse(payload)).toThrow()
  }
})

it('records local reading deltas monotonically, clamps at daily bounds, and persists in IndexedDB', async () => {
  const once = recordReadingActivity([], {
    deviceId: 'laptop-1',
    date: '2026-12-23',
    seconds: 120,
    enWords: 350,
  })
  const clamped = recordReadingActivity(once, {
    deviceId: 'laptop-1',
    date: '2026-12-23',
    seconds: MAX_DAILY_SECONDS,
    jaChars: 500,
  })
  expect(clamped).toEqual([
    { deviceId: 'laptop-1', date: '2026-12-23', seconds: MAX_DAILY_SECONDS, enWords: 350, jaChars: 500 },
  ])

  expect(await readReadingActivity()).toEqual([])
  await appendReadingActivity({ deviceId: 'laptop-1', date: '2026-12-23', seconds: 45, enWords: 80 })
  await appendReadingActivity({ deviceId: 'laptop-1', date: '2026-12-23', seconds: 15, jaChars: 200 })
  expect(await readReadingActivity()).toEqual([
    { deviceId: 'laptop-1', date: '2026-12-23', seconds: 60, enWords: 80, jaChars: 200 },
  ])
  await writeReadingActivity([])
  expect(await readReadingActivity()).toEqual([])
})
