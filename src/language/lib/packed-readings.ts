import { z } from 'zod'
import { column, findRow, offsets, prepareColumns } from './packed-columns'
import type { Span } from './tokenize'

const data = z.strictObject({ forms: column, readings: column, count: z.int().min(1).max(250_000) })
export const packedReadings = data
  .extend(offsets.shape)
  .refine((value) => value.positions.length === (value.count + 1) * 2)
export interface Reading extends Span {
  kana: string
}
export interface ReadingIndex {
  maxLength: (code: number) => number
  get: (form: string) => Reading[] | undefined
}

export async function prepareReadings(raw: unknown, cooperative: boolean) {
  const rows = data.parse(raw)
  return { ...rows, ...(await prepareColumns(rows.forms, rows.readings, rows.count, 512, cooperative)) }
}

export function readingIndex(packed: z.infer<typeof packedReadings>): ReadingIndex {
  return {
    maxLength: (code) => packed.longest[code] ?? 0,
    get(form) {
      const row = findRow(packed, packed.readings, form)
      if (!row) return
      // Validate just the matched plan. Keep the other rows in the packed string.
      const parts: Reading[] = []
      let previous = 0
      for (const item of row.value.split(' ')) {
        const match = /^(\d+),(\d+),([\p{Script=Hiragana}\p{Script=Katakana}ー]+)$/u.exec(item)
        if (!match) return
        const start = Number(match[1])
        const end = start + Number(match[2])
        if (start < previous || end > form.length || !/^[\p{Script=Han}々]+$/u.test(form.slice(start, end)))
          return
        parts.push({ start, end, kana: match[3] })
        previous = end
      }
      return parts
    },
  }
}
