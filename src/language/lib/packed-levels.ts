import { z } from 'zod'
import { column, findRow, offsets, prepareColumns } from './packed-columns'
import type { LevelIndex } from './resources'

const data = z.strictObject({
  forms: column,
  roots: column,
  tiers: z
    .string()
    .min(1)
    .max(250_000)
    .regex(/^[1-6]+$/),
})
export const packedLevels = data
  .extend(offsets.shape)
  .refine((value) => value.positions.length === (value.tiers.length + 1) * 2)

export async function prepareLevels(raw: unknown, cooperative: boolean) {
  const dataRows = data.parse(raw)
  const { forms, roots, tiers } = dataRows
  return { ...dataRows, ...(await prepareColumns(forms, roots, tiers.length, 72, cooperative)) }
}

export function levelIndex(packed: z.infer<typeof packedLevels>): LevelIndex {
  const startsPhrase = new Set(packed.phrases)
  return {
    maxLength: (firstCode) => packed.longest[firstCode] ?? 0,
    beginsPhrase: (term) => startsPhrase.has(term),
    get(term) {
      const row = findRow(packed, packed.roots, term)
      if (row) return { level: packed.tiers.charCodeAt(row.index) - 48, lemma: row.value || term }
    },
  }
}
