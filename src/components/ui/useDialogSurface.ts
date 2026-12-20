import { useLayoutEffect, useRef } from 'react'

export function useDialogSurface() {
  const ref = useRef<HTMLDialogElement>(null)
  useLayoutEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    const doc = dialog.ownerDocument
    const view = doc.defaultView
    doc.querySelector('[data-dialog-exit]')?.remove()
    dialog.showModal()
    // The top layer makes the shelf inert but still lets the document scroll
    // under the backdrop. Block only that target to leave long sheets native.
    const keepStill = (event: Event) => {
      if (event.target === dialog && event.cancelable) event.preventDefault()
    }
    doc.addEventListener('wheel', keepStill, { passive: false })
    dialog.addEventListener('touchmove', keepStill, { passive: false })

    return () => {
      doc.removeEventListener('wheel', keepStill)
      dialog.removeEventListener('touchmove', keepStill)
      if (!view?.matchMedia?.('(prefers-reduced-motion: no-preference)').matches || doc.hidden) {
        dialog.close()
        return
      }
      const { top, left, width, height } = dialog.getBoundingClientRect()
      const scroll = dialog.scrollTop
      const opacity = view.getComputedStyle(dialog).opacity
      dialog.close()

      // React removes the element before this microtask. Only the detached
      // contents fade out, so focus and the Android back handler immediately
      // belong to the next screen. Do not clone forms or leave a second dialog.
      queueMicrotask(() => {
        if (!width || dialog.isConnected || !dialog.firstChild || doc.querySelector('dialog[open]')) return
        const layer = doc.createElement('div')
        const card = doc.createElement('div')
        layer.dataset.dialogExit = ''
        layer.inert = true
        layer.setAttribute('aria-hidden', 'true')
        layer.style.opacity = opacity
        card.className = 'dialog-retired'
        card.style.top = `${top}px`
        card.style.left = `${left}px`
        card.style.width = `${width}px`
        card.style.height = `${height}px`
        card.replaceChildren(...dialog.childNodes)
        for (const field of card.querySelectorAll(
          'input[type="password"], input[autocomplete="off"], input[type="file"]',
        )) {
          if (field instanceof HTMLInputElement) {
            field.value = ''
            field.removeAttribute('value')
          }
        }
        for (const item of card.querySelectorAll('[id]')) item.removeAttribute('id')
        layer.append(card)
        doc.body.append(layer)
        card.scrollTop = scroll
        const dispose = () => {
          view.clearTimeout(deadline)
          layer.remove()
        }
        const deadline = view.setTimeout(dispose, 220)
        layer.addEventListener('animationend', dispose, { once: true })
        layer.addEventListener('animationcancel', dispose, { once: true })
      })
    }
  }, [])
  return ref
}
