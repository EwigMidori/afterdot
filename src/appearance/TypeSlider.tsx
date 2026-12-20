import { type CSSProperties, useEffect, useRef, useState } from 'react'
import { t } from '../language/pairs'
import './type-slider.css'

const scales = {
  fontSize: [t('字号', 'Font size'), 14, 32, 1],
  side: [t('边距', 'Side margins'), 8, 44, 2],
  lineHeight: [t('行距', 'Line spacing'), 1.3, 2.4, 0.05],
  paragraphGap: [t('段距', 'Paragraph gap'), 0, 1.6, 0.1],
  vertical: [t('上下', 'Top and bottom'), 8, 48, 2],
  width: [t('行宽', 'Line width'), 480, 880, 20],
} as const

export interface SliderActions {
  apply: (patch: Partial<Record<keyof typeof scales, number>>) => void
  preview?: (patch?: Partial<Record<keyof typeof scales, number>>) => void
}
interface Props extends SliderActions {
  kind: keyof typeof scales
  value: number
}
export function TypeSlider({ kind, value, apply, preview }: Props) {
  const [label, min, max, step] = scales[kind]
  const [pending, setPending] = useState<number>()
  const drag = useRef(false)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  useEffect(() => () => clearTimeout(timer.current), [])
  const current = pending ?? value
  const ratio = (current - min) / (max - min)
  const size = kind === 'fontSize'
  const track: CSSProperties & { '--ratio': number } = { '--ratio': ratio }
  const finish = (next: number) => {
    if (!drag.current) return
    clearTimeout(timer.current)
    drag.current = false
    preview?.()
    setPending(undefined)
    if (next !== value) apply({ [kind]: next })
  }
  return (
    <div className="type-slider" data-size={size} style={track}>
      {size && (
        <button
          type="button"
          aria-label={t('减小字号', 'Decrease font size')}
          disabled={value <= min}
          onClick={() => apply({ fontSize: value - 1 })}
        >
          A
        </button>
      )}
      <div className="type-track">
        <span aria-hidden="true" data-edge={ratio >= 0.5 ? 'left' : 'right'}>
          {!size && label}
        </span>
        <span className="type-knob" aria-hidden="true">
          {current}
        </span>
        <input
          type="range"
          aria-label={label}
          min={min}
          max={max}
          step={step}
          value={current}
          onPointerDown={(event) => {
            if (event.isPrimary && event.button === 0) {
              drag.current = true
              event.currentTarget.setPointerCapture?.(event.pointerId)
            }
          }}
          onChange={(event) => {
            const next = event.currentTarget.valueAsNumber
            if (!drag.current) {
              apply({ [kind]: next })
              return
            }
            setPending(next)
            clearTimeout(timer.current)
            timer.current = setTimeout(() => preview?.({ [kind]: next }), 90)
          }}
          onPointerUp={(event) => finish(event.currentTarget.valueAsNumber)}
          onLostPointerCapture={(event) => finish(event.currentTarget.valueAsNumber)}
          onPointerCancel={() => finish(value)}
          onBlur={(event) => finish(event.currentTarget.valueAsNumber)}
        />
      </div>
      {size && (
        <button
          type="button"
          aria-label={t('增大字号', 'Increase font size')}
          disabled={value >= max}
          onClick={() => apply({ fontSize: value + 1 })}
        >
          A
        </button>
      )}
    </div>
  )
}
