import { useId } from 'react'
import './choice-switch.css'

interface Props {
  label: string
  detail: string
  checked: boolean
  toggle: (checked: boolean) => void
}

export function ChoiceSwitch({ label, detail, checked, toggle }: Props) {
  const description = useId()
  return (
    <button
      type="button"
      className="choice-switch"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={description}
      onClick={() => toggle(!checked)}
    >
      <span>
        {label}
        <small id={description}>{detail}</small>
      </span>
      <span className="switch-track" aria-hidden="true" />
    </button>
  )
}
