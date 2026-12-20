import { Check, Columns2, Columns3, Columns4, List } from 'lucide-react'
import type { SettingsProps } from '../appearance/Appearance'
import { Dialog } from '../components/ui/Dialog'

const choices = [
  [2, '两列', Columns2],
  [3, '三列', Columns3],
  [4, '四列', Columns4],
] as const
export function ShelfLayout({ prefs, change, close }: SettingsProps & { close: () => void }) {
  return (
    <Dialog title="书架布局" close={close}>
      <div className="profiles">
        {choices.map(([columns, label, Icon]) => (
          <button
            type="button"
            key={columns}
            aria-pressed={prefs.mode === 'grid' && prefs.columns === columns}
            onClick={() => {
              change({ mode: 'grid', columns })
              close()
            }}
          >
            <Icon size={19} />
            {label}
            {prefs.mode === 'grid' && prefs.columns === columns && <Check className="choice-check" />}
          </button>
        ))}
        <button
          type="button"
          aria-pressed={prefs.mode === 'list'}
          onClick={() => {
            change({ mode: 'list' })
            close()
          }}
        >
          <List size={19} />
          列表{prefs.mode === 'list' && <Check className="choice-check" />}
        </button>
      </div>
    </Dialog>
  )
}
