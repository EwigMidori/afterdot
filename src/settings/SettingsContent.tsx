import {
  ArchiveRestore,
  BookOpenCheck,
  Info,
  Languages,
  Layers,
  ShieldCheck,
  SlidersHorizontal,
} from 'lucide-react'
import { lazy, type ReactNode, startTransition, useState } from 'react'
import { version } from '../../package.json'
import { Appearance, type SettingsProps } from '../appearance/Appearance'
import { themes } from '../appearance/themes'
import { typographyFor } from '../appearance/typography'
import { courses } from '../language/courses'
import { t } from '../language/pairs'
import { SettingsGroup, SettingsRow } from './SettingsRow'

const AboutDialog = lazy(async () => ({ default: (await import('./AboutDialog')).AboutDialog }))
const BackupDialog = lazy(async () => ({ default: (await import('../backup/BackupDialog')).BackupDialog }))
const LearningSettings = lazy(async () => ({
  default: (await import('../language/LearningSettings')).LearningSettings,
}))

export interface SettingsPageProps extends SettingsProps {
  active?: boolean
  switchLanguage: () => void
  replay: () => void
  familiar: string[]
  saveFamiliar: (next: string[]) => Promise<void>
}
interface ContentProps extends SettingsPageProps {
  edition?: string
  account?: ReactNode
  data?: ReactNode
  legal?: ReactNode
}
type Panel = 'level' | 'settings' | 'backup' | 'about' | 'privacy'

export function SettingsContent({
  prefs,
  change,
  familiar,
  saveFamiliar,
  replay,
  switchLanguage,
  edition,
  account,
  data,
  legal,
}: ContentProps) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const open = (next: Panel) => startTransition(() => setPanel(next))
  const close = () => setPanel(null)
  const language = courses[prefs.profile]
  return (
    <section className="settings-page">
      <h1>{t('设置', 'Settings')}</h1>
      <nav className="settings-sections" aria-label={t('设置选项', 'Settings options')}>
        {account}
        <SettingsGroup title={t('阅读与学习', 'Reading & learning')}>
          <SettingsRow
            icon={Languages}
            label={t('语言', 'Languages')}
            detail={`${t('简体中文', 'English')} → ${language.label}`}
            onClick={switchLanguage}
          />
          <SettingsRow
            icon={Layers}
            label={t('学习水平', 'Study level')}
            detail={language.levels[prefs.study[prefs.profile].level - 1]}
            onClick={() => open('level')}
          />
          <SettingsRow
            icon={SlidersHorizontal}
            label={t('阅读设置', 'Reading settings')}
            detail={`${themes[prefs.theme].name} · ${typographyFor(prefs).fontSize}`}
            onClick={() => open('settings')}
          />
        </SettingsGroup>
        {data ?? (
          <SettingsGroup title={t('数据与隐私', 'Data & privacy')}>
            <SettingsRow
              icon={ArchiveRestore}
              label={t('备份与恢复', 'Backup & restore')}
              detail={t('本地 ZIP', 'Local ZIP')}
              onClick={() => open('backup')}
            />
            <SettingsRow
              icon={ShieldCheck}
              label={t('隐私说明', 'Privacy')}
              onClick={() => open('privacy')}
            />
          </SettingsGroup>
        )}
        <SettingsGroup title={t('帮助与关于', 'Help & about')}>
          <SettingsRow icon={BookOpenCheck} label={t('阅读引导', 'Reading guide')} onClick={replay} />
          <SettingsRow
            icon={Info}
            label={t('关于句末', 'About Afterdot')}
            detail={version}
            onClick={() => open('about')}
          />
        </SettingsGroup>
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
      {(panel === 'about' || panel === 'privacy') && (
        <AboutDialog
          dark={prefs.theme === 'dark'}
          privacy={panel === 'privacy'}
          edition={edition}
          legal={legal}
          close={close}
        />
      )}
      {panel === 'settings' && <Appearance prefs={prefs} change={change} close={close} />}
    </section>
  )
}
