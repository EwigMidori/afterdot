import { useMemo, useState } from 'react'
import { t } from '../../language/pairs'
import type { Word } from '../word'

export const filters = [
  ['learning', t('学习中', 'Learning')],
  ['pending', t('待补全', 'Pending')],
  ['known', t('已掌握', 'Known')],
] as const

const pageSize = 25

export function useVocabulary(words: Word[]) {
  const groups = useMemo(() => {
    const result: Record<Word['status'], Word[]> = { learning: [], pending: [], known: [] }
    for (const word of words) result[word.status].push(word)
    for (const group of Object.values(result)) group.sort((a, b) => b.created - a.created)
    return result
  }, [words])
  const [active, setActive] = useState<Word['status']>(
    () => filters.find(([key]) => groups[key].length)?.[0] ?? 'learning',
  )
  const [requested, setRequested] = useState(0)
  const shown = groups[active]
  const count = Math.ceil(shown.length / pageSize)
  const page = Math.max(0, Math.min(requested, count - 1))
  const visible = shown.slice(page * pageSize, (page + 1) * pageSize)
  function select(key: Word['status']) {
    setActive(key)
    setRequested(0)
  }
  return { active, select, groups, visible, page, count, move: setRequested }
}
