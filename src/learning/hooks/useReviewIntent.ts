import { type MouseEvent, useRef } from 'react'

interface Press {
  id: string
  x: number
  y: number
  at: number
}

// A second tap may arrive at the old button's coordinates after its card was removed.
// A keyboard action or a tap elsewhere should still work on the very next frame.
export function useReviewIntent() {
  const last = useRef<Press | null>(null)
  return (id: string, event: MouseEvent<HTMLButtonElement>) => {
    if (event.detail === 0) return true
    const { clientX: x, clientY: y, timeStamp: at } = event
    const previous = last.current
    if (
      previous &&
      previous.id !== id &&
      at - previous.at < 260 &&
      Math.hypot(x - previous.x, y - previous.y) < 18
    )
      return false
    last.current = { id, x, y, at }
    return true
  }
}
