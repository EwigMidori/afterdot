import { useRef, useState } from 'react'

type SaveState = 'idle' | 'saving' | 'error'

// A native commit can span several input events. Keep the draft and answer visible on failure.
export function useLearningSave() {
  const lock = useRef(false)
  const [state, setState] = useState<SaveState>('idle')
  async function save(write: () => void | Promise<void>) {
    if (lock.current) return false
    lock.current = true
    setState('saving')
    try {
      await write()
      setState('idle')
      return true
    } catch {
      setState('error')
      return false
    } finally {
      lock.current = false
    }
  }
  return { save, busy: state === 'saving', error: state === 'error' }
}
