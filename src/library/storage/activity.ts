import { type DBSchema, openDB } from 'idb'
import { z } from 'zod'
import { t } from '../../language/pairs'

export const MAX_DAILY_SECONDS = 86_400
export const MAX_DAILY_EN_WORDS = 500_000
export const MAX_DAILY_JA_CHARS = 2_000_000
export const MAX_ACTIVITY_ENTRIES = 20_000

const RESERVED_KEYS = new Set(['__proto__', 'constructor', 'prototype'])

function isValidCalendarDate(value: string): boolean {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
  if (!match) return false
  const year = Number(match[1])
  const month = Number(match[2])
  const day = Number(match[3])
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) return false
  const check = new Date(Date.UTC(year, month - 1, day))
  return check.getUTCFullYear() === year && check.getUTCMonth() === month - 1 && check.getUTCDate() === day
}

export const activityDeviceIdSchema = z
  .string()
  .regex(/^[a-zA-Z0-9_-]{1,64}$/)
  .refine((value) => !RESERVED_KEYS.has(value), t('无效的设备 ID', 'Invalid device ID.'))

export const localDateSchema = z
  .string()
  .refine(isValidCalendarDate, t('无效的日期格式，应为 YYYY-MM-DD', 'Invalid date, expected YYYY-MM-DD.'))

export const readingActivityEntrySchema = z.strictObject({
  deviceId: activityDeviceIdSchema,
  date: localDateSchema,
  seconds: z.int().min(0).max(MAX_DAILY_SECONDS),
  enWords: z.int().min(0).max(MAX_DAILY_EN_WORDS),
  jaChars: z.int().min(0).max(MAX_DAILY_JA_CHARS),
})
export type ReadingActivityEntry = z.infer<typeof readingActivityEntrySchema>

export const readingActivityDeltaSchema = z.strictObject({
  deviceId: activityDeviceIdSchema,
  date: localDateSchema,
  seconds: z.int().min(0).max(MAX_DAILY_SECONDS).default(0),
  enWords: z.int().min(0).max(MAX_DAILY_EN_WORDS).default(0),
  jaChars: z.int().min(0).max(MAX_DAILY_JA_CHARS).default(0),
})
export type ReadingActivityDelta = z.input<typeof readingActivityDeltaSchema>

function entryKey(entry: Pick<ReadingActivityEntry, 'deviceId' | 'date'>): string {
  return `${entry.deviceId}\0${entry.date}`
}

function compareEntries(a: ReadingActivityEntry, b: ReadingActivityEntry): number {
  if (a.date !== b.date) return a.date < b.date ? -1 : 1
  if (a.deviceId !== b.deviceId) return a.deviceId < b.deviceId ? -1 : 1
  return 0
}

export const readingActivitySchema = z
  .array(readingActivityEntrySchema)
  .max(MAX_ACTIVITY_ENTRIES)
  .refine(
    (entries) => {
      const seen = new Set<string>()
      for (const entry of entries) {
        const key = entryKey(entry)
        if (seen.has(key)) return false
        seen.add(key)
      }
      return true
    },
    t('阅读日志存在重复记录', 'Duplicate reading activity entry.'),
  )
export type ReadingActivity = z.infer<typeof readingActivitySchema>

export interface DailyReadingSummary {
  date: string
  seconds: number
  enWords: number
  jaChars: number
}

export interface ReadingTotals {
  days: number
  seconds: number
  enWords: number
  jaChars: number
}

function isNonZero(entry: ReadingActivityEntry): boolean {
  return entry.seconds > 0 || entry.enWords > 0 || entry.jaChars > 0
}

function finalizeEntries(entries: Iterable<ReadingActivityEntry>): ReadingActivity {
  const list = Array.from(entries).filter(isNonZero).sort(compareEntries)
  if (list.length <= MAX_ACTIVITY_ENTRIES) return list
  // Keep the most recent entries under the total order (date, deviceId) to preserve
  // CRDT join-semilattice commutativity, associativity, and idempotency.
  return list.slice(list.length - MAX_ACTIVITY_ENTRIES)
}

export function normalizeReadingActivity(entries?: ReadingActivity): ReadingActivity {
  if (!entries?.length) return []
  return finalizeEntries(readingActivitySchema.parse(entries))
}

// CRDT G-Counter join: distinct (deviceId, date) entries stay separate; identical
// (deviceId, date) entries merge monotonically by per-field Math.max.
export function mergeReadingActivity(
  ...ledgers: ReadonlyArray<ReadingActivity | undefined>
): ReadingActivity {
  const merged = new Map<string, ReadingActivityEntry>()
  for (const ledger of ledgers) {
    if (!ledger?.length) continue
    for (const entry of readingActivitySchema.parse(ledger)) {
      if (!isNonZero(entry)) continue
      const key = entryKey(entry)
      const previous = merged.get(key)
      if (!previous) {
        merged.set(key, { ...entry })
      } else {
        merged.set(key, {
          deviceId: entry.deviceId,
          date: entry.date,
          seconds: Math.max(previous.seconds, entry.seconds),
          enWords: Math.max(previous.enWords, entry.enWords),
          jaChars: Math.max(previous.jaChars, entry.jaChars),
        })
      }
    }
  }
  return finalizeEntries(merged.values())
}

export function recordReadingActivity(ledger: ReadingActivity, delta: ReadingActivityDelta): ReadingActivity {
  const increment = readingActivityDeltaSchema.parse(delta)
  const current = normalizeReadingActivity(ledger)
  if (!increment.seconds && !increment.enWords && !increment.jaChars) return current
  const map = new Map(current.map((entry) => [entryKey(entry), { ...entry }]))
  const key = entryKey(increment)
  const previous = map.get(key)
  map.set(key, {
    deviceId: increment.deviceId,
    date: increment.date,
    seconds: Math.min(MAX_DAILY_SECONDS, (previous?.seconds ?? 0) + increment.seconds),
    enWords: Math.min(MAX_DAILY_EN_WORDS, (previous?.enWords ?? 0) + increment.enWords),
    jaChars: Math.min(MAX_DAILY_JA_CHARS, (previous?.jaChars ?? 0) + increment.jaChars),
  })
  return finalizeEntries(map.values())
}

export function sameReadingActivity(a?: ReadingActivity, b?: ReadingActivity): boolean {
  const left = normalizeReadingActivity(a)
  const right = normalizeReadingActivity(b)
  if (left.length !== right.length) return false
  for (let index = 0; index < left.length; index++) {
    const x = left[index]
    const y = right[index]
    if (
      x.deviceId !== y.deviceId ||
      x.date !== y.date ||
      x.seconds !== y.seconds ||
      x.enWords !== y.enWords ||
      x.jaChars !== y.jaChars
    )
      return false
  }
  return true
}

export function summarizeDailyReading(ledger?: ReadingActivity): DailyReadingSummary[] {
  const byDate = new Map<string, DailyReadingSummary>()
  for (const entry of normalizeReadingActivity(ledger)) {
    const existing = byDate.get(entry.date)
    if (!existing) {
      byDate.set(entry.date, {
        date: entry.date,
        seconds: entry.seconds,
        enWords: entry.enWords,
        jaChars: entry.jaChars,
      })
    } else {
      existing.seconds += entry.seconds
      existing.enWords += entry.enWords
      existing.jaChars += entry.jaChars
    }
  }
  return Array.from(byDate.values()).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0))
}

export function summarizeReadingTotals(
  ledger?: ReadingActivity,
  range?: { from?: string; to?: string },
): ReadingTotals {
  const from = range?.from !== undefined ? localDateSchema.parse(range.from) : undefined
  const to = range?.to !== undefined ? localDateSchema.parse(range.to) : undefined
  let days = 0
  let seconds = 0
  let enWords = 0
  let jaChars = 0
  for (const day of summarizeDailyReading(ledger)) {
    if (from !== undefined && day.date < from) continue
    if (to !== undefined && day.date > to) continue
    days++
    seconds += day.seconds
    enWords += day.enWords
    jaChars += day.jaChars
  }
  return { days, seconds, enWords, jaChars }
}

interface ActivityDatabase extends DBSchema {
  ledger: { key: 'current'; value: ReadingActivity }
}

function openActivityDb() {
  return openDB<ActivityDatabase>('afterdot-reading-activity', 1, {
    upgrade(db) {
      db.createObjectStore('ledger')
    },
  })
}

export async function readStoredReadingActivity(): Promise<ReadingActivity> {
  const db = await openActivityDb()
  try {
    const raw: unknown = await db.get('ledger', 'current')
    return raw === undefined ? [] : normalizeReadingActivity(readingActivitySchema.parse(raw))
  } finally {
    db.close()
  }
}

export async function writeStoredReadingActivity(entries: ReadingActivity): Promise<void> {
  const normalized = normalizeReadingActivity(entries)
  const db = await openActivityDb()
  try {
    await db.put('ledger', normalized, 'current')
  } finally {
    db.close()
  }
}
