import './dialog.css'
import { X } from 'lucide-react'
import { type ReactNode, useRef } from 'react'
import { t } from '../../language/pairs'
import { useDialogSurface } from './useDialogSurface'
import { useSheetDrag } from './useSheetDrag'

interface DialogProps {
  title: string
  close: () => void
  back?: () => void
  heading?: ReactNode
  children: ReactNode
}
export function Dialog({ title, heading, close, back = close, children }: DialogProps) {
  const ref = useDialogSurface()
  const header = useSheetDrag(ref, close)
  const pressedBackdrop = useRef<{ x: number; y: number } | null>(null)
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onKeyDown={(event) => {
        if (event.key === 'Escape') event.stopPropagation()
      }}
      onCancel={(event) => {
        // A native file chooser also emits cancel, bubbling from its input.
        if (event.target !== event.currentTarget) return
        event.preventDefault()
        back()
      }}
      onPointerDown={(event) => {
        pressedBackdrop.current =
          event.target === event.currentTarget && event.button === 0
            ? { x: event.clientX, y: event.clientY }
            : null
      }}
      onPointerMove={(event) => {
        const origin = pressedBackdrop.current
        if (origin && Math.hypot(event.clientX - origin.x, event.clientY - origin.y) > 9)
          pressedBackdrop.current = null
      }}
      onPointerCancel={() => {
        pressedBackdrop.current = null
      }}
      onClick={(event) => {
        // Keep the modal in the top layer until the WebView delivers its final click.
        if (event.target === event.currentTarget && pressedBackdrop.current) {
          event.stopPropagation()
          close()
        }
        pressedBackdrop.current = null
      }}
    >
      <div className="dialog-content">
        <header ref={header}>
          {heading ?? <h2>{title}</h2>}
          <button type="button" aria-label={t('关闭', 'Close')} className="icon" onClick={close}>
            <X />
          </button>
        </header>
        {children}
      </div>
    </dialog>
  )
}
