import type { Book, ReadingPatch } from '../data'

type Position = Pick<Book, 'cfi' | 'progress' | 'lastOpenedAt'>

// Only the last visible page is relevant. A bookmark, app switch or exit
// bypasses the quiet period and commits the freshest position immediately.
export function positionWriter(save: (patch: ReadingPatch) => Promise<void>, report: () => void) {
  let latest: Position | undefined
  let pending: Position | undefined
  let timer: ReturnType<typeof setTimeout> | undefined
  let deadline: ReturnType<typeof setTimeout> | undefined
  const clear = () => {
    clearTimeout(timer)
    clearTimeout(deadline)
    timer = undefined
    deadline = undefined
  }
  const flush = (patch?: ReadingPatch) => {
    clear()
    const position = pending
    pending = undefined
    if (!position && !patch) return
    void save({ ...position, ...patch }).catch(() => {
      if (latest === position) pending = position
      report()
    })
  }
  return {
    move(position: Position) {
      if (position.cfi === latest?.cfi && position.progress === latest.progress) return
      latest = position
      pending = position
      clearTimeout(timer)
      timer = setTimeout(() => flush(), 450)
      deadline ??= setTimeout(() => flush(), 1600)
    },
    flush,
    finish() {
      flush()
      return latest
    },
  }
}
