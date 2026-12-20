import { BookOpen, RotateCcw, Settings } from 'lucide-react'

export const destinations = [
  ['shelf', '书架', BookOpen],
  ['review', '复习', RotateCcw],
  ['settings', '设置', Settings],
] as const
export type Destination = (typeof destinations)[number][0]
export type HomePage = Destination | 'vocab'

export function neighbor(tab: Destination, dx: number) {
  const index = destinations.findIndex(([id]) => tab === id)
  return destinations[index - Math.sign(dx)]?.[0]
}
