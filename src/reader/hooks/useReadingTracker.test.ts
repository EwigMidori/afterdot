import { describe, expect, it, vi } from 'vitest'
import {
  ACTIVE_WINDOW_MS,
  createReadingTracker,
  estimateReadingUnits,
  MAX_STEP_EN_WORDS,
  MAX_STEP_JA_CHARS,
} from './useReadingTracker'

describe('estimateReadingUnits', () => {
  it('counts English words and Japanese chars with per-step upper bounds', () => {
    expect(estimateReadingUnits("Alice's wonderland, chapter 1!", 'en')).toBe(4)
    expect(estimateReadingUnits('word '.repeat(MAX_STEP_EN_WORDS + 100), 'en')).toBe(MAX_STEP_EN_WORDS)
    expect(estimateReadingUnits('吾輩は猫である。 名前はまだ無い。', 'ja')).toBe(16)
    expect(estimateReadingUnits('あ'.repeat(MAX_STEP_JA_CHARS + 200), 'ja')).toBe(MAX_STEP_JA_CHARS)
  })
})

describe('createReadingTracker', () => {
  it('tracks active seconds, pauses when hidden/blocked/idle, and avoids duplicate CFI counting', async () => {
    let now = 1_000_000
    let visible = true
    let blocked = false
    const persist = vi.fn(async () => {})
    const tracker = createReadingTracker({
      profile: 'en',
      deviceId: 'dev-test',
      now: () => now,
      isVisible: () => visible,
      isBlocked: () => blocked,
      persist,
    })

    // Active ticks count.
    tracker.tick()
    tracker.tick()
    // Hidden pauses ticks.
    visible = false
    tracker.tick()
    visible = true
    // Blocked pauses ticks.
    blocked = true
    tracker.tick()
    blocked = false
    // Idle past ACTIVE_WINDOW_MS pauses ticks.
    now += ACTIVE_WINDOW_MS + 1000
    tracker.tick()
    // Interaction resumes ticks.
    tracker.touch()
    tracker.tick()

    // Forward CFI records once; revisiting or going backward does not double count.
    tracker.recordLocation({ cfi: 'c1', progress: 0.1 }, 120)
    tracker.recordLocation({ cfi: 'c1', progress: 0.1 }, 120)
    tracker.recordLocation({ cfi: 'c0', progress: 0.05 }, 80)
    tracker.recordLocation({ cfi: 'c2', progress: 0.2 }, 150)

    expect(tracker.pending()).toEqual({ seconds: 3, enWords: 270, jaChars: 0 })
    await tracker.flush()
    expect(persist).toHaveBeenCalledTimes(1)
    expect(persist).toHaveBeenCalledWith(
      expect.objectContaining({ deviceId: 'dev-test', seconds: 3, enWords: 270, jaChars: 0 }),
    )
    expect(tracker.pending()).toEqual({ seconds: 0, enWords: 0, jaChars: 0 })
  })

  it('restores pending counters when persistence fails', async () => {
    const persist = vi.fn(async () => {
      throw new Error('offline')
    })
    const tracker = createReadingTracker({
      profile: 'ja',
      deviceId: 'dev-test',
      persist,
    })
    tracker.tick()
    tracker.recordLocation({ cfi: 'c1', progress: 0.1 }, 300)
    await tracker.flush()
    expect(tracker.pending()).toEqual({ seconds: 1, enWords: 0, jaChars: 300 })
  })
})
