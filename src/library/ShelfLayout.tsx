import {
  ArrowDownAZ,
  CalendarPlus,
  Check,
  Clock,
  Columns2,
  Columns3,
  Columns4,
  List,
  TrendingUp,
} from 'lucide-react'
import type { SettingsProps } from '../appearance/Appearance'
import { Dialog } from '../components/ui/Dialog'
import { t } from '../language/pairs'
import type { ShelfSort } from './shelfSort'

const choices = [
  [2, t('两列', '2 columns'), Columns2],
  [3, t('三列', '3 columns'), Columns3],
  [4, t('四列', '4 columns'), Columns4],
] as const
const sortChoices = [
  ['recent', t('最近打开', 'Recently opened'), Clock],
  ['added', t('最近添加', 'Recently added'), CalendarPlus],
  ['progress', t('阅读进度', 'Reading progress'), TrendingUp],
  ['title', t('书名', 'Title'), ArrowDownAZ],
] as const satisfies ReadonlyArray<readonly [ShelfSort, string, unknown]>
export function ShelfLayout({ prefs, change, close }: SettingsProps & { close: () => void }) {
  const sort = prefs.shelfSort ?? 'recent'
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
      <fieldset className="shelf-sort">
        <legend className="shelf-sort-title">{t('排序方式', 'Sort by')}</legend>
        <div className="profiles">
          {sortChoices.map(([value, label, Icon]) => (
            <button
              type="button"
              key={value}
              aria-pressed={sort === value}
              onClick={() => {
                change({ shelfSort: value })
                close()
              }}
            >
              <Icon size={19} />
              {label}
              {sort === value && <Check className="choice-check" />}
            </button>
          ))}
        </div>
      </fieldset>
    </Dialog>
  )
}
