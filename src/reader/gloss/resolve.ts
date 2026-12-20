import type { QueryClient } from '@tanstack/react-query'
import { dictionaryQuery } from '../../language/lib/resources'
import type { Preferences } from '../../library/data'
import type { Lookup } from '../../selection'
import { findDefinition } from '../lib/lookup'

export interface GlossTarget {
  lookup: Lookup
  write: (meaning: string) => void
}

// Keep first-sense explanations legible. The original tap target still opens
// the full definition, including any omitted qualifiers.
export function shortMeaning(value: string) {
  const first = value
    .trim()
    .replace(/^[a-z.]+\s+/i, '')
    .split(/[，,、；;。\n]/u)[0]
    .trim()
  if (!/\p{Script=Han}/u.test(first)) return ''
  const chars = Array.from(first)
  return chars.length > 7 ? `${chars.slice(0, 6).join('')}…` : first
}

export function createGlossReader(client: QueryClient) {
  return async (targets: GlossTarget[], prefs: Preferences, current: () => boolean) => {
    for (const { lookup, write } of targets) {
      if (!current()) return
      const sample = findDefinition(lookup)
      if (sample.entry && sample.meaning) {
        write(sample.meaning)
        continue
      }
      // Leave ambiguous entries for the reader to choose from in the lookup panel.
      const entry = await client.fetchQuery(dictionaryQuery(client, prefs.profile, lookup.text))
      if (current() && entry?.senses.length === 1) write(entry.senses[0])
    }
  }
}
