import { describe, expect, it } from 'vitest'
import { formatProgressPercent, scrubSensitivity, stepScrubValue } from './progressScrub'

describe('progressScrub', () => {
  it('maps horizontal speed to fast, interpolated medium, and slow fine precision', () => {
    const fast = scrubSensitivity(420, 0)
    expect(fast.multiplier).toBe(1)
    expect(fast.fine).toBe(false)
    expect(fast.tier).toBe('normal')

    const mid = scrubSensitivity(225, 0)
    expect(mid.multiplier).toBeCloseTo(0.675, 2)
    expect(mid.fine).toBe(false)
    expect(mid.tier).toBe('medium')

    const slow = scrubSensitivity(50, 0)
    expect(slow.multiplier).toBe(0.1)
    expect(slow.fine).toBe(true)
    expect(slow.tier).toBe('fine')
  })

  it('caps multiplier when dragging vertically away from the track', () => {
    const finePull = scrubSensitivity(500, 45)
    expect(finePull.multiplier).toBe(0.25)
    expect(finePull.fine).toBe(true)
    expect(finePull.tier).toBe('fine')

    const ultraPull = scrubSensitivity(500, 95)
    expect(ultraPull.multiplier).toBe(0.08)
    expect(ultraPull.fine).toBe(true)
    expect(ultraPull.tier).toBe('ultra-fine')

    // Negative vertical offset behaves identically.
    expect(scrubSensitivity(500, -100).multiplier).toBe(0.08)
  })

  it('steps progress proportionally, applies sensitivity, and clamps to [0, 1000]', () => {
    const normalStep = stepScrubValue({
      current: 500,
      deltaX: 20,
      trackWidth: 200,
      speedPxPerSec: 400,
      verticalOffsetPx: 0,
    })
    expect(normalStep.value).toBeCloseTo(600, 5)

    const slowStep = stepScrubValue({
      current: 500,
      deltaX: 20,
      trackWidth: 200,
      speedPxPerSec: 40,
      verticalOffsetPx: 0,
    })
    expect(slowStep.value).toBeCloseTo(510, 5)

    const clampedHigh = stepScrubValue({
      current: 990,
      deltaX: 100,
      trackWidth: 200,
      speedPxPerSec: 500,
      verticalOffsetPx: 0,
    })
    expect(clampedHigh.value).toBe(1000)

    const clampedLow = stepScrubValue({
      current: 5,
      deltaX: -100,
      trackWidth: 200,
      speedPxPerSec: 500,
      verticalOffsetPx: 0,
    })
    expect(clampedLow.value).toBe(0)
  })

  it('formats percent with one decimal while dragging and integer when idle', () => {
    expect(formatProgressPercent(436, true)).toBe('43.6%')
    expect(formatProgressPercent(436, false)).toBe('44%')
    expect(formatProgressPercent(1200, true)).toBe('100.0%')
  })
})
