import { explanationLanguage, t } from '../language/pairs'
import { createFsrsScheduler } from './adapters/fsrs'
import { type Grade, grades } from './domain/scheduler'
import { createStudy, reviewQueue } from './domain/study'
import type { Word } from './schema'

export type { Grade, MemoryState, Scheduler } from './domain/scheduler'
export { reviewQueue, reviewTime } from './domain/study'
export { collectionLookup, findCollection, upsertWord } from './lib/collection'
export type { Word } from './schema'

const study = createStudy(createFsrsScheduler(), () => Date.now(), explanationLanguage())
export const { newWord, defineWord, completePending, toggleKnown, rate } = study
const labels: Record<Grade, string> = {
  again: t('重来', 'Again'),
  hard: t('困难', 'Hard'),
  good: t('良好', 'Good'),
  easy: t('简单', 'Easy'),
}
export const ratings = grades.map((grade) => [grade, labels[grade]] as const)
export function preview(word: Word, now: number, automatic = false) {
  return study.preview(word, now, automatic).map((option) => ({ ...option, label: labels[option.grade] }))
}
export function dueCount(words: readonly Word[], now = Date.now()) {
  return reviewQueue(words, now).remaining
}

export function describeDelay(delay: number): string {
  const minutes = Math.max(1, Math.round(delay / 60_000))
  if (minutes < 60) return t(`${minutes} 分钟`, `${minutes} min`)
  if (minutes < 1440) return t(`${Math.round(minutes / 60)} 小时`, `${Math.round(minutes / 60)} hr`)
  return t(`${Math.round(minutes / 1440)} 天`, `${Math.round(minutes / 1440)} d`)
}
