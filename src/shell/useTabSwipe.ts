import { useEffectEvent, useLayoutEffect, useRef, useState } from 'react'
import { backLayer } from './back'
import { type Destination, destinations, type HomePage, neighbor } from './destinations'
import { bindGestures } from './gestures'

export function useTabSwipe(view: Window, page: HomePage | undefined, navigate: (tab: Destination) => void) {
  const track = useRef<HTMLDivElement>(null)
  const switchTo = useEffectEvent(navigate)
  const pending = useRef<{ page: Destination; from: number }>(undefined)
  const previous = useRef<Destination>(undefined)
  const suspended = useRef<Destination>(undefined)
  const retired = useRef(new Set<Destination>())
  const [versions, setVersions] = useState<Partial<Record<Destination, number>>>({})

  useLayoutEffect(() => {
    const node = track.current
    const tab = page === 'vocab' ? 'review' : page
    const entry = pending.current
    pending.current = undefined
    if (!node || !tab) {
      suspended.current = previous.current
      previous.current = undefined
      retired.current.clear()
      return bindGestures(view, view.document)
    }
    const returning = suspended.current === tab
    suspended.current = undefined
    if (previous.current && previous.current !== tab) retired.current.add(previous.current)
    previous.current = tab
    retired.current.delete(tab)

    const index = destinations.findIndex(([id]) => id === tab)
    const base = `${-index * 100}% 0`
    const reduced = view.matchMedia('(prefers-reduced-motion: reduce)')
    let drag: { origin: number; width: number; position: number } | undefined
    let easing: Animation | undefined
    const stopEasing = () => {
      if (!easing) return
      easing.onfinish = null
      easing.cancel()
      easing = undefined
    }

    // Reset the previous page only once it is outside the viewport, so its
    // scroll position and local UI state remain intact during the slide.
    const retire = () => {
      const tabs = Array.from(retired.current)
      retired.current.clear()
      if (!tabs.length) return
      for (const id of tabs) {
        const panel = node.children[destinations.findIndex(([destination]) => destination === id)]
        if (panel instanceof HTMLElement) panel.scrollTop = 0
      }
      setVersions((current) => {
        const next = { ...current }
        for (const id of tabs) next[id] = (next[id] ?? 0) + 1
        return next
      })
    }

    const settle = (from: number) => {
      stopEasing()
      node.style.translate = base
      if (reduced.matches || Math.abs(from + index * node.getBoundingClientRect().width) < 1) {
        retire()
        return
      }
      easing = node.animate([{ translate: `${from}px 0` }, { translate: base }], {
        duration: 220,
        easing: view.getComputedStyle(node).getPropertyValue('--ease-standard'),
      })
      easing.onfinish = retire
    }

    if (entry?.page === tab) settle(entry.from)
    else if (returning) {
      node.style.translate = base
      retire()
    } else {
      node.style.translate = base
      const panel = node.children[index]
      if (panel instanceof HTMLElement) panel.scrollTop = 0
      retire()
    }

    const detach = bindGestures(
      view,
      view.document,
      page === 'vocab'
        ? undefined
        : {
            move(dx) {
              if (!drag) {
                const bounds = node.getBoundingClientRect()
                const origin = bounds.left - (node.parentElement?.getBoundingClientRect().left ?? 0)
                stopEasing()
                drag = { origin, width: bounds.width, position: origin }
              }
              const { origin, width } = drag
              const offset = origin + dx + index * width
              const distance = neighbor(tab, offset)
                ? Math.max(-width, Math.min(width, offset))
                : 14 * Math.tanh(offset / 145)
              drag.position = -index * width + distance
              node.style.translate = `${drag.position}px 0`
            },
            end(dx) {
              if (!drag) return
              const { position } = drag
              drag = undefined
              const next = dx && !backLayer(view.document) ? neighbor(tab, dx) : undefined
              if (next) {
                pending.current = { page: next, from: position }
                switchTo(next)
              } else settle(position)
            },
          },
    )
    return () => {
      detach()
      stopEasing()
    }
  }, [view, page])
  return { track, versions }
}
