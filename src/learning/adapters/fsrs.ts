import { type Card, createEmptyCard, type Grade as FsrsGrade, fsrs, Rating, State } from 'ts-fsrs'
import { z } from 'zod'
import { t } from '../../language/pairs'
import { type Grade, type MemoryState, type Scheduler, type Stage, stages } from '../domain/scheduler'
import { timestamp } from '../lib/timestamp'

const count = z.int().nonnegative()
const snapshotSchema = z.strictObject({
  name: z.literal('fsrs'),
  version: z.literal(1),
  elapsedDays: count,
  scheduledDays: count,
  learningSteps: count,
  lapses: count,
  lastReview: timestamp.optional(),
})

export const storedMemory = z
  .strictObject({
    version: z.literal(1),
    due: timestamp,
    stability: z.number().nonnegative(),
    difficulty: z.number().min(0).max(10),
    status: z.enum(stages),
    repetitions: count,
    successes: count,
    engine: snapshotSchema,
  })
  .refine(
    (state) =>
      state.successes <= state.repetitions &&
      state.engine.lapses <= state.repetitions &&
      (state.repetitions === 0
        ? state.status === 'new' && !state.engine.lastReview
        : Boolean(state.engine.lastReview)),
    t('复习次数或调度记录异常', 'Invalid review count or schedule'),
  )
  .transform((state): MemoryState => state)

const gradeToFsrs: Record<Grade, FsrsGrade> = {
  again: Rating.Again,
  hard: Rating.Hard,
  good: Rating.Good,
  easy: Rating.Easy,
}
const stageFromFsrs: Record<State, Stage> = {
  [State.New]: 'new',
  [State.Learning]: 'learning',
  [State.Review]: 'review',
  [State.Relearning]: 'relearning',
}
const stageToFsrs: Record<Stage, State> = {
  new: State.New,
  learning: State.Learning,
  review: State.Review,
  relearning: State.Relearning,
}

function decode(state: MemoryState): Card {
  const data = snapshotSchema.parse(state.engine)
  return {
    state: stageToFsrs[state.status],
    due: state.due,
    stability: state.stability,
    difficulty: state.difficulty,
    reps: state.repetitions,
    elapsed_days: data.elapsedDays,
    scheduled_days: data.scheduledDays,
    learning_steps: data.learningSteps,
    lapses: data.lapses,
    last_review: data.lastReview,
  }
}

function encode(card: Card, successes: number): MemoryState {
  const engine = {
    name: 'fsrs',
    version: 1,
    elapsedDays: card.elapsed_days,
    scheduledDays: card.scheduled_days,
    learningSteps: card.learning_steps,
    lapses: card.lapses,
    lastReview: card.last_review,
  } satisfies z.infer<typeof snapshotSchema>
  return {
    version: 1,
    due: card.due,
    stability: card.stability,
    difficulty: card.difficulty,
    status: stageFromFsrs[card.state],
    repetitions: card.reps,
    successes,
    engine,
  }
}

// No raw Card, State or Rating crosses this boundary.
export function createFsrsScheduler(): Scheduler {
  const engine = fsrs()
  return {
    create: (now) => encode(createEmptyCard(now), 0),
    preview(state, now) {
      const outcomes = engine.repeat(decode(state), now)
      return {
        again: encode(outcomes[Rating.Again].card, state.successes),
        hard: encode(outcomes[Rating.Hard].card, state.successes + 1),
        good: encode(outcomes[Rating.Good].card, state.successes + 1),
        easy: encode(outcomes[Rating.Easy].card, state.successes + 1),
      }
    },
    apply(state, grade, now) {
      const outcome = engine.next(decode(state), now, gradeToFsrs[grade])
      return encode(outcome.card, state.successes + Number(grade !== 'again'))
    },
  }
}
