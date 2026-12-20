import type { QueryClient } from '@tanstack/react-query'
import { dictionaryQuery } from '../../language/lib/resources'
import type { Preferences } from '../../library/data'
import type { Lookup } from '../../selection'
import { findDefinition } from '../lib/lookup'

export interface GlossTarget {
  lookup: Lookup
  write: (meaning: string) => void
}

export { shortMeaning } from './shortMeaning'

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
