import { ChevronRight, type LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import './settings.css'

interface GroupProps {
  title?: string
  children: ReactNode
}

export function SettingsGroup({ title, children }: GroupProps) {
  return (
    <section className="settings-group" aria-label={title}>
      {title && <h3>{title}</h3>}
      <div className="settings-list">{children}</div>
    </section>
  )
}

interface RowProps {
  icon: LucideIcon
  label: string
  detail?: string
  onClick: () => void
  accent?: boolean
  success?: boolean
  disabled?: boolean
}

export function SettingsRow({ icon: Icon, label, detail, onClick, accent, success, disabled }: RowProps) {
  return (
    <button
      type="button"
      className="settings-row"
      aria-label={label}
      aria-description={detail}
      data-accent={accent || undefined}
      disabled={disabled}
      onClick={onClick}
    >
      <Icon className="settings-symbol" size={20} aria-hidden="true" />
      <span className="settings-label">{label}</span>
      {detail && (
        <small className="settings-detail" data-success={success || undefined}>
          {detail}
        </small>
      )}
      <ChevronRight className="settings-chevron" size={17} aria-hidden="true" />
    </button>
  )
}
