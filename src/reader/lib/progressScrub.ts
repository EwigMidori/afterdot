export type ScrubTier = 'normal' | 'medium' | 'fine' | 'ultra-fine'

export interface ScrubSensitivity {
  multiplier: number
  fine: boolean
  tier: ScrubTier
}

export interface ScrubStepInput {
  current: number
  deltaX: number
  trackWidth: number
  speedPxPerSec: number
  verticalOffsetPx: number
}

const FAST_SPEED = 350
const SLOW_SPEED = 100
const MEDIUM_FLOOR = 0.35
const SLOW_MULTIPLIER = 0.1
const PULL_FINE_PX = 40
const PULL_ULTRA_PX = 90
const PULL_FINE_CAP = 0.25
const PULL_ULTRA_CAP = 0.08

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function scrubSensitivity(speedPxPerSec: number, verticalOffsetPx: number): ScrubSensitivity {
  const speed = Math.max(0, Math.abs(speedPxPerSec))
  const pull = Math.abs(verticalOffsetPx)

  let speedMultiplier: number
  if (speed >= FAST_SPEED) {
    speedMultiplier = 1
  } else if (speed > SLOW_SPEED) {
    const ratio = (speed - SLOW_SPEED) / (FAST_SPEED - SLOW_SPEED)
    speedMultiplier = MEDIUM_FLOOR + ratio * (1 - MEDIUM_FLOOR)
  } else {
    speedMultiplier = SLOW_MULTIPLIER
  }

  let pullCap = 1
  if (pull >= PULL_ULTRA_PX) pullCap = PULL_ULTRA_CAP
  else if (pull >= PULL_FINE_PX) pullCap = PULL_FINE_CAP

  const multiplier = Math.min(speedMultiplier, pullCap)
  let tier: ScrubTier = 'normal'
  if (multiplier <= PULL_ULTRA_CAP) tier = 'ultra-fine'
  else if (multiplier <= PULL_FINE_CAP) tier = 'fine'
  else if (multiplier < 0.99) tier = 'medium'

  return {
    multiplier,
    fine: multiplier <= MEDIUM_FLOOR,
    tier,
  }
}

export function stepScrubValue(input: ScrubStepInput): ScrubSensitivity & { value: number } {
  const width = Math.max(1, input.trackWidth)
  const sensitivity = scrubSensitivity(input.speedPxPerSec, input.verticalOffsetPx)
  const next = clamp(input.current + (input.deltaX / width) * 1000 * sensitivity.multiplier, 0, 1000)
  return { value: next, ...sensitivity }
}

export function formatProgressPercent(value: number, dragging: boolean): string {
  const clamped = clamp(value, 0, 1000)
  if (dragging) return `${(clamped / 10).toFixed(1)}%`
  return `${Math.round(clamped / 10)}%`
}
