export const grades = ['again', 'hard', 'good', 'easy'] as const
export type Grade = (typeof grades)[number]

export const stages = ['new', 'learning', 'review', 'relearning'] as const
export type Stage = (typeof stages)[number]

export interface MemoryState {
  readonly version: 1
  readonly due: Date
  readonly stability: number
  readonly difficulty: number
  readonly status: Stage
  readonly repetitions: number
  readonly successes: number
  // Only the adapter that created this payload may inspect it.
  readonly engine: unknown
}

export interface Scheduler {
  create(now: Date): MemoryState
  preview(state: MemoryState, now: Date): Readonly<Record<Grade, MemoryState>>
  apply(state: MemoryState, grade: Grade, now: Date): MemoryState
}
