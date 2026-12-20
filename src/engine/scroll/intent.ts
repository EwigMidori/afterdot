export type Direction = 'prev' | 'next'

export interface Boundary {
  prev: boolean
  next: boolean
}

interface Point {
  screenX: number
  screenY: number
}

export const pullDistance = 64

export function chapterPull(start: Point, end: Point, edge: Boundary) {
  const dy = start.screenY - end.screenY
  const distance = Math.abs(dy)
  const direction: Direction = dy > 0 ? 'next' : 'prev'
  if (distance < 8 || !edge[direction] || distance < Math.abs(end.screenX - start.screenX) * 1.5) return
  return { direction, distance, ready: distance >= pullDistance }
}

// A trackpad keeps sending small deltas after the user lifts their fingers.
// Let a burst finish at the last line, then require fresh intent to turn.
export function wheelIntent() {
  let last = -Infinity
  let direction: Direction | undefined
  let total = 0
  let burst: 'new' | 'scrolling' | 'turned' = 'new'
  return (time: number, delta: number, atBoundary: boolean) => {
    const next = delta > 0 ? 'next' : 'prev'
    const pause = time - last
    // A mouse often sends a distinct notch every ~100 ms. Momentum on a
    // trackpad emits smaller or more closely spaced events.
    if (pause > 180 || next !== direction || (burst === 'scrolling' && pause > 80 && Math.abs(delta) >= 72)) {
      total = 0
      burst = 'new'
    }
    last = time
    direction = next
    if (burst === 'turned') return 'consume'
    if (!atBoundary) burst = 'scrolling'
    if (burst === 'scrolling') return 'scroll'
    total += Math.abs(delta)
    if (total < 72) return 'scroll'
    burst = 'turned'
    return 'turn'
  }
}
