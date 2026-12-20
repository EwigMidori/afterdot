import { BookMarked, BookOpenCheck, ChevronRight, Database, Languages, Layers, Settings2 } from 'lucide-react'
import { lazy, startTransition, useState } from 'react'
import { version } from '../../package.json'
import { Appearance, type SettingsProps } from '../appearance/Appearance'
import { themes } from '../appearance/themes'
import { typographyFor } from '../appearance/typography'
import { Dialog } from '../components/ui/Dialog'
import { courses } from '../language/courses'
import { t } from '../language/pairs'
import { Brand } from '../onboarding/Welcome'
import './settings.css'

const BackupDialog = lazy(async () => ({ default: (await import('../backup/BackupDialog')).BackupDialog }))
const LearningSettings = lazy(async () => ({
  default: (await import('../language/LearningSettings')).LearningSettings,
}))

interface Props extends SettingsProps {
  switchLanguage: () => void
  replay: () => void
  familiar: string[]
  saveFamiliar: (next: string[]) => Promise<void>
}
const sections = [
  ['languages', t('语言', 'Languages'), Languages],
  ['level', t('学习水平', 'Study level'), Layers],
  ['settings', t('阅读设置', 'Reading settings'), Settings2],
  ['guide', t('阅读引导', 'Reading guide'), BookOpenCheck],
  ['backup', t('备份与恢复', 'Backup & restore'), Database],
  ['about', t('关于句末', 'About Afterdot'), BookMarked],
] as const
type Panel = (typeof sections)[number][0]

export function SettingsPage({ prefs, change, familiar, saveFamiliar, replay, switchLanguage }: Props) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const close = () => setPanel(null)
  const language = courses[prefs.profile]
  const detail: Partial<Record<Panel, string>> = {
    languages: `${t('简体中文', 'English')} · ${language.label}`,
    level: `${language.label} · ${language.levels[prefs.study[prefs.profile].level - 1]}`,
    settings: `${themes[prefs.theme].name} · ${typographyFor(prefs).fontSize}`,
  }
  return (
    <section className="settings-page">
      <h1>{t('设置', 'Settings')}</h1>
      <nav aria-label={t('设置选项', 'Settings options')}>
        {sections.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            onClick={() => {
              if (id === 'languages') switchLanguage()
              else if (id === 'guide') replay()
              else startTransition(() => setPanel(id))
            }}
          >
            <Icon size={21} aria-hidden="true" />
            {label}
            <small>{detail[id]}</small>
            <ChevronRight size={17} />
          </button>
        ))}
      </nav>
      {panel === 'backup' && <BackupDialog prefs={prefs} close={close} />}
      {panel === 'level' && (
        <LearningSettings
          prefs={prefs}
          change={change}
          close={close}
          familiar={familiar}
          saveFamiliar={saveFamiliar}
        />
      )}
      {panel === 'about' && (
        <Dialog title={t('关于句末', 'About Afterdot')} close={close}>
          <div className="mb-5 flex justify-center">
            <Brand dark={prefs.theme === 'dark'} />
          </div>
          <p className="mt-4 text-muted-foreground">
            {version} · {t('离线版', 'Offline edition')}
          </p>
          <p className="mt-3 text-muted-foreground">
            {t(
              '英汉词典取自 ECDICT。日汉词典改编自中文维基词典贡献者，经 Kaikki.org 提取和简体转换，按 CC BY-SA 4.0 共享。日英词典改编自英文维基词典贡献者，由 Kaikki.org 通过 Wiktextract 提取，按 CC BY-SA 4.0 共享。分级数据来自 Jonathan Waller 和 Bluskyo。',
              'English–Chinese definitions come from ECDICT. Japanese–Chinese definitions are adapted from Chinese Wiktionary contributors via Kaikki.org and converted to simplified Chinese under CC BY-SA 4.0. Japanese–English definitions are adapted from English Wiktionary contributors via Kaikki.org and Wiktextract under CC BY-SA 4.0. JLPT levels are based on data from Jonathan Waller and Bluskyo.',
            )}
          </p>
        </Dialog>
      )}

      {panel === 'settings' && <Appearance prefs={prefs} change={change} close={close} />}
    </section>
  )
}
