import { Check, Columns2, Columns3, Columns4, List } from 'lucide-react'
import type { SettingsProps } from '../appearance/Appearance'
import { Dialog } from '../components/ui/Dialog'
import { t } from '../language/pairs'

const choices = [
  [2, t('两列', '2 columns'), Columns2],
  [3, t('三列', '3 columns'), Columns3],
  [4, t('四列', '4 columns'), Columns4],
] as const
export function ShelfLayout({ prefs, change, close }: SettingsProps & { close: () => void }) {
  return (
    <Dialog title={t('书架布局', 'Library layout')} close={close}>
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
          {t('列表', 'List')}
          {prefs.mode === 'list' && <Check className="choice-check" />}
        </button>
      </div>
    </Dialog>
  )
}
