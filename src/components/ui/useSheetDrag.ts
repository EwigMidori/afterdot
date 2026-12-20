import { type RefObject, useEffect, useEffectEvent, useRef } from 'react'

interface Drag {
  id: number
  startY: number
  startX: number
  startTime: number
  height: number
  moving: boolean
}

export function useSheetDrag(surface: RefObject<HTMLDialogElement | null>, close: () => void) {
  const handle = useRef<HTMLElement>(null)
  const requestClose = useEffectEvent(close)
  useEffect(() => {
    const header = handle.current
    const sheet = surface.current
    const view = sheet?.ownerDocument.defaultView
    if (!header || !sheet || !view?.matchMedia) return
    const narrow = view.matchMedia('(max-width: 640px)')
    const quiet = view.matchMedia('(prefers-reduced-motion: reduce)')
    let drag: Drag | undefined
    let releaseFrame = 0
    const restore = () => {
      delete sheet.dataset.dragging
      sheet.style.removeProperty('translate')
    }
    const start = (event: PointerEvent) => {
      if (!narrow.matches || event.button !== 0 || !event.isPrimary) return
      if (event.target instanceof Element && event.target.closest('button')) return
      view.cancelAnimationFrame(releaseFrame)
      const height = sheet.getBoundingClientRect().height
      drag = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: event.timeStamp,
        height,
        moving: false,
      }
      header.setPointerCapture?.(event.pointerId)
    }
    // Chromium may interpret a quick pull as a fling and consume the next tap.
    // Only claim the title gesture. Buttons and scrollable content stay native.
    const claimTitle = (event: TouchEvent) => {
      if (drag && event.cancelable && event.touches.length === 1) event.preventDefault()
    }
    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      const distance = Math.max(0, event.clientY - drag.startY)
      if (!drag.moving) {
        if (distance < 5 || distance < Math.abs(event.clientX - drag.startX)) return
        drag.moving = true
        sheet.dataset.dragging = ''
      }
      if (!quiet.matches) {
        const offset = distance / (1 + distance / Math.max(240, drag.height))
        sheet.style.translate = `0 ${offset}px`
      }
    }
    const cancel = (event: PointerEvent) => {
      if (drag?.id !== event.pointerId) return
      drag = undefined
      restore()
    }
    const finish = (event: PointerEvent) => {
      if (drag?.id !== event.pointerId) return
      const { startY, startTime, moving, height } = drag
      drag = undefined
      const distance = event.clientY - startY
      const flick = distance >= 40 && distance / Math.max(1, event.timeStamp - startTime) > 0.7
      if (!moving || (!flick && distance < Math.min(100, height * 0.32))) {
        restore()
        return
      }
      // Finish dispatching this gesture before exposing the books below it.
      // The parent can decline the close while a save is in progress.
      releaseFrame = view.requestAnimationFrame(() => {
        requestClose()
        restore()
      })
    }
    header.addEventListener('pointerdown', start)
    header.addEventListener('touchstart', claimTitle, { passive: false })
    header.addEventListener('pointermove', move)
    header.addEventListener('pointerup', finish)
    header.addEventListener('pointercancel', cancel)
    header.addEventListener('lostpointercapture', cancel)
    return () => {
      view.cancelAnimationFrame(releaseFrame)
      header.removeEventListener('pointerdown', start)
      header.removeEventListener('touchstart', claimTitle)
      header.removeEventListener('pointermove', move)
      header.removeEventListener('pointerup', finish)
      header.removeEventListener('pointercancel', cancel)
      header.removeEventListener('lostpointercapture', cancel)
    }
  }, [surface])
  return handle
}
