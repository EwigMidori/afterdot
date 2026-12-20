import { dictionary, translations } from '../../samples'
import type { Lookup } from '../../selection'

function normalize(value: string) {
  return value.replace(/\s+/g, ' ').replace(/[“”]/g, '"').replace(/[‘’]/g, "'").trim().toLowerCase()
}
const records = translations.map((entry) => ({
  ...entry,
  key: normalize(entry.en),
}))
export function findDefinition(lookup: Lookup) {
  const key = normalize(lookup.sentence)
  const term = normalize(lookup.text)
  const entry =
    records.find((item) => item.key === key) ??
    (!lookup.selected && key.length > 10 ? records.find((item) => item.key.includes(key)) : undefined)
  const paired = entry?.pairs.find(([word]) => normalize(word) === term)
  const meaning = paired?.[3] ?? paired?.[1] ?? (Object.hasOwn(dictionary, term) ? dictionary[term] : '')
  const pairs =
    entry?.pairs.map(([source, target, lemma = source, gloss = target, reading = '']) => ({
      source,
      target,
      lemma,
      gloss,
      reading,
    })) ?? []
  return { entry, pairs, meaning, lemma: paired?.[2], reading: paired?.[4] }
}
