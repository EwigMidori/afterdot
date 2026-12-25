import { type RefObject, useEffect, useEffectEvent, useRef } from 'react'

export type SheetDragDirection = 'down' | 'up'

export interface SheetDragOptions {
  direction?: SheetDragDirection
  mediaQuery?: string
  allowContentEdge?: boolean
}

interface Drag {
  id: number
  startY: number
  startX: number
  startTime: number
  height: number
  moving: boolean
  fromHeader: boolean
}

function isAtDismissEdge(sheet: HTMLElement, direction: SheetDragDirection): boolean {
  if (direction === 'down') return sheet.scrollTop <= 1
  return sheet.scrollTop + sheet.clientHeight >= sheet.scrollHeight - 1
}

export function useSheetDrag<T extends HTMLElement = HTMLDialogElement>(
  surface: RefObject<T | null>,
  close: () => void,
  options: SheetDragOptions = {},
) {
  const { direction = 'down', mediaQuery = '(max-width: 640px)', allowContentEdge = false } = options
  const handle = useRef<HTMLElement>(null)
  const requestClose = useEffectEvent(close)

  useEffect(() => {
    const header = handle.current
    const sheet = surface.current
    const view = sheet?.ownerDocument.defaultView
    if (!sheet || !view?.matchMedia) return
    if (!allowContentEdge && !header) return

    const activeQuery = view.matchMedia(mediaQuery)
    const quiet = view.matchMedia('(prefers-reduced-motion: reduce)')
    const listenTarget: HTMLElement = allowContentEdge ? sheet : (header as HTMLElement)
    const sign = direction === 'down' ? 1 : -1
    let drag: Drag | undefined
    let releaseFrame = 0

    const restore = () => {
      delete sheet.dataset.dragging
      sheet.style.removeProperty('translate')
    }

    const start = (event: PointerEvent) => {
      if (!activeQuery.matches || event.button !== 0 || !event.isPrimary) return
      const target = event.target instanceof Element ? event.target : null
      if (target?.closest('button, a, input, select, textarea, summary')) return
      const fromHeader = Boolean(header && target && header.contains(target))
      if (!fromHeader && (!allowContentEdge || !isAtDismissEdge(sheet, direction))) return
      view.cancelAnimationFrame(releaseFrame)
      drag = {
        id: event.pointerId,
        startX: event.clientX,
        startY: event.clientY,
        startTime: event.timeStamp,
        height: sheet.getBoundingClientRect().height,
        moving: false,
        fromHeader,
      }
      if (fromHeader && header) {
        header.setPointerCapture?.(event.pointerId)
      }
    }

    // Chromium may interpret a quick pull as a fling and consume the next tap.
    // Claim the title gesture immediately; content edge drags claim on touchmove once past threshold.
    const claimTitle = (event: TouchEvent) => {
      if (drag?.fromHeader && event.cancelable && event.touches.length === 1) {
        event.preventDefault()
      }
    }

    const claimEdgeMove = (event: TouchEvent) => {
      if (drag?.moving && event.cancelable && event.touches.length === 1) {
        event.preventDefault()
      }
    }

    const move = (event: PointerEvent) => {
      if (!drag || event.pointerId !== drag.id) return
      const deltaAlong = (event.clientY - drag.startY) * sign
      const distance = Math.max(0, deltaAlong)
      if (!drag.moving) {
        // Cancel edge drag if the user starts scrolling inward into the content.
        if (!drag.fromHeader && deltaAlong < -5) {
          drag = undefined
          return
        }
        if (distance < 5 || distance < Math.abs(event.clientX - drag.startX)) return
        if (!drag.fromHeader && !isAtDismissEdge(sheet, direction)) {
          drag = undefined
          return
        }
        drag.moving = true
        sheet.dataset.dragging = ''
        if (!drag.fromHeader) {
          sheet.setPointerCapture?.(event.pointerId)
        }
      }
      if (!quiet.matches) {
        const offset = distance / (1 + distance / Math.max(240, drag.height))
        sheet.style.translate = `0 ${sign * offset}px`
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
      const distance = (event.clientY - startY) * sign
      const flick = distance >= 40 && distance / Math.max(1, event.timeStamp - startTime) > 0.7
      if (!moving || (!flick && distance < Math.min(100, height * 0.32))) {
        restore()
        return
      }
      releaseFrame = view.requestAnimationFrame(() => {
        requestClose()
        restore()
      })
    }

    listenTarget.addEventListener('pointerdown', start)
    listenTarget.addEventListener('touchstart', claimTitle, { passive: false })
    listenTarget.addEventListener('touchmove', claimEdgeMove, { passive: false })
    listenTarget.addEventListener('pointermove', move)
    listenTarget.addEventListener('pointerup', finish)
    listenTarget.addEventListener('pointercancel', cancel)
    listenTarget.addEventListener('lostpointercapture', cancel)
    return () => {
      view.cancelAnimationFrame(releaseFrame)
      restore()
      listenTarget.removeEventListener('pointerdown', start)
      listenTarget.removeEventListener('touchstart', claimTitle)
      listenTarget.removeEventListener('touchmove', claimEdgeMove)
      listenTarget.removeEventListener('pointermove', move)
      listenTarget.removeEventListener('pointerup', finish)
      listenTarget.removeEventListener('pointercancel', cancel)
      listenTarget.removeEventListener('lostpointercapture', cancel)
    }
  }, [surface, direction, mediaQuery, allowContentEdge])

  return handle
}
