import { createEmptyCard, fsrs, Rating, State } from 'ts-fsrs'
import { expect, it } from 'vitest'
import { type Grade, grades } from '../domain/scheduler'
import { createFsrsScheduler, storedMemory } from './fsrs'

it('四档预览与实际评分一致，跨复习与重学的 JSON 往返保留全部调度字段', () => {
  const origin = new Date('2026-12-19T14:30:00Z')
  const scheduler = createFsrsScheduler()
  const reference = fsrs()
  let memory = scheduler.create(origin)
  let direct = createEmptyCard(origin)
  const steps: Grade[] = ['good', 'good', 'again', 'hard', 'easy', 'good', 'again', 'easy', 'hard']
  const referenceGrades = {
    again: Rating.Again,
    hard: Rating.Hard,
    good: Rating.Good,
    easy: Rating.Easy,
  } as const
  const names = {
    [State.New]: 'new',
    [State.Learning]: 'learning',
    [State.Review]: 'review',
    [State.Relearning]: 'relearning',
  } as const
  let successes = 0
  for (const grade of steps) {
    const now = direct.due
    const restored = storedMemory.parse(JSON.parse(JSON.stringify(memory)))
    expect(restored).toEqual(memory)
    const options = scheduler.preview(restored, now)
    for (const choice of grades) {
      expect(scheduler.apply(restored, choice, now)).toEqual(options[choice])
    }
    expect(restored).toEqual(memory)
    memory = scheduler.apply(restored, grade, now)
    direct = reference.next(direct, now, referenceGrades[grade]).card
    if (grade !== 'again') successes++
    expect(memory).toEqual({
      version: 1,
      due: direct.due,
      stability: direct.stability,
      difficulty: direct.difficulty,
      status: names[direct.state],
      repetitions: direct.reps,
      successes,
      engine: {
        name: 'fsrs',
        version: 1,
        lapses: direct.lapses,
        scheduledDays: direct.scheduled_days,
        elapsedDays: direct.elapsed_days,
        learningSteps: direct.learning_steps,
        lastReview: direct.last_review,
      },
    })
  }
})

it('无法识别的调度版本或未完成的调度快照在导入边界拒绝', () => {
  const memory = createFsrsScheduler().create(new Date('2026-12-19T14:30:00Z'))
  for (const damaged of [
    { ...memory, version: 2 },
    { ...memory, engine: { name: 'fsrs', version: 2 } },
    { ...memory, repetitions: 0, successes: 1 },
    { ...memory, repetitions: 1 },
    { ...memory, difficulty: 11 },
    { ...memory, due: 'not-a-date' },
  ])
    expect(storedMemory.safeParse(damaged).success).toBe(false)
})
