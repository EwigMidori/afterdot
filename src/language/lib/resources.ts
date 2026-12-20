import { type QueryClient, queryOptions } from '@tanstack/react-query'
import { z } from 'zod'
import type { Language } from '../courses'
import { languageProfile } from '../profile'
import { loadLevels, loadReadings } from './load-levels'

const tier = z.int().min(1).max(6)
const detail = z.tuple([z.string(), z.string(), z.array(z.string()).min(1), tier])
const limits = z.array(z.string().min(1)).length(64)
// A package contains thousands of entries. Verify the object once, then
// validate only the requested row before returning any definition.
const dictionary = z.custom<Record<string, unknown>>(
  (value) => typeof value === 'object' && value !== null && !Array.isArray(value),
)
const noNetwork = { staleTime: Infinity, networkMode: 'always', retry: false } as const

export interface Entry {
  lemma: string
  pronunciation: string
  senses: string[]
  level: number
}
export interface WordLevel {
  level: number
  lemma: string
}
export interface LevelIndex {
  get(term: string): WordLevel | undefined
  maxLength?: (code: number) => number
  beginsPhrase?: (term: string) => boolean
}
export type AssetReader = (language: Language, key: string) => Promise<unknown>

async function readPackage(language: Language, key: string): Promise<unknown> {
  const response = await fetch(new URL(languageProfile(language).assetPath(key), document.baseURI))
  if (!response.ok) throw new Error('本地词典读取失败')
  const data = await response.arrayBuffer()
  if (typeof DecompressionStream !== 'undefined') {
    const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('gzip'))
    return new Response(stream).json()
  }
  const { gunzipSync, strFromU8 } = await import('fflate')
  return JSON.parse(strFromU8(gunzipSync(new Uint8Array(data))))
}

export function languageLevels(language: Language, read: AssetReader = readPackage) {
  return queryOptions({
    ...noNetwork,
    queryKey: ['language', language, 'levels'],
    queryFn: () => loadLevels(language, read, read === readPackage),
    gcTime: 30_000,
    structuralSharing: false,
  })
}

export function japaneseReadings(enabled: boolean, read: AssetReader = readPackage) {
  return queryOptions({
    ...noNetwork,
    enabled,
    queryKey: ['language', 'ja', 'readings'],
    queryFn: () => loadReadings(read, read === readPackage),
    gcTime: 30_000,
    structuralSharing: false,
  })
}

export function dictionaryQuery(
  client: QueryClient,
  language: Language,
  raw: string,
  read: AssetReader = readPackage,
) {
  const term = languageProfile(language).normalizeTerm(raw)
  return queryOptions({
    ...noNetwork,
    queryKey: ['language', language, 'term', term],
    queryFn: async (): Promise<Entry | null> => {
      if (!term || term.length > 64) return null
      const bounds = await client.ensureQueryData({
        ...noNetwork,
        queryKey: ['language', language, 'bounds'],
        queryFn: async () => limits.parse(await read(language, 'bounds')),
      })
      const slot = bounds.findIndex((end) => end >= term)
      if (slot < 0) return null
      const section = await client.ensureQueryData({
        ...noNetwork,
        queryKey: ['language', language, 'section', slot],
        queryFn: async () => dictionary.parse(await read(language, String(slot))),
        gcTime: 5_000,
        structuralSharing: false,
      })
      if (!Object.hasOwn(section, term)) return null
      const [base, pronunciation, senses, level] = detail.parse(section[term])
      return { lemma: base || term, pronunciation, senses, level }
    },
  })
}
