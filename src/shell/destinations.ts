import { BookOpen, RotateCcw, Settings } from 'lucide-react'

import { t } from '../language/pairs'

export const destinations = [
  ['shelf', t('书架', 'Bookshelf'), BookOpen],
  ['review', t('复习', 'Review'), RotateCcw],
  ['settings', t('设置', 'Settings'), Settings],
] as const
export type Destination = (typeof destinations)[number][0]
export type HomePage = Destination | 'vocab'

export function neighbor(tab: Destination, dx: number) {
  const index = destinations.findIndex(([id]) => tab === id)
  return destinations[index - Math.sign(dx)]?.[0]
}
