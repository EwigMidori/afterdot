import { BookMarked, BookOpenCheck, ChevronRight, Database, Layers, Settings2 } from 'lucide-react'
import { lazy, startTransition, useState } from 'react'
import { version } from '../../package.json'
import { Appearance, type SettingsProps } from '../appearance/Appearance'
import { themes } from '../appearance/themes'
import { typographyFor } from '../appearance/typography'
import { Dialog } from '../components/ui/Dialog'
import { courses } from '../language/courses'
import { Brand } from '../onboarding/Welcome'
import './settings.css'

const BackupDialog = lazy(async () => ({ default: (await import('../backup/BackupDialog')).BackupDialog }))
const LearningSettings = lazy(async () => ({
  default: (await import('../language/LearningSettings')).LearningSettings,
}))

interface Props extends SettingsProps {
  replay: () => void
  familiar: string[]
  saveFamiliar: (next: string[]) => Promise<void>
}
const sections = [
  ['level', '学习水平', Layers],
  ['settings', '阅读设置', Settings2],
  ['guide', '阅读引导', BookOpenCheck],
  ['backup', '备份与恢复', Database],
  ['about', '关于句末', BookMarked],
] as const
type Panel = (typeof sections)[number][0]

export function SettingsPage({ prefs, change, familiar, saveFamiliar, replay }: Props) {
  const [panel, setPanel] = useState<Panel | null>(null)
  const close = () => setPanel(null)
  const language = courses[prefs.profile]
  const detail: Partial<Record<Panel, string>> = {
    level: `${language.label} · ${language.levels[prefs.study[prefs.profile].level - 1]}`,
    settings: `${themes[prefs.theme].name} · ${typographyFor(prefs).fontSize}`,
  }
  return (
    <section className="settings-page">
      <h1>设置</h1>
      <nav aria-label="设置选项">
        {sections.map(([id, label, Icon]) => (
          <button
            key={id}
            type="button"
            aria-label={label}
            onClick={() => (id === 'guide' ? replay() : startTransition(() => setPanel(id)))}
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
        <Dialog title="关于句末" close={close}>
          <div className="mb-5 flex justify-center">
            <Brand dark={prefs.theme === 'dark'} />
          </div>
          <p className="mt-4 text-muted-foreground">{version} · 离线版</p>
          <p className="mt-3 text-muted-foreground">
            英汉词典取自 ECDICT。日语词典改编自中文维基词典贡献者，经 Kaikki.org 提取和简体转换，按 CC BY-SA
            4.0 共享。分级数据来自 Jonathan Waller 和 Bluskyo。
          </p>
        </Dialog>
      )}

      {panel === 'settings' && <Appearance prefs={prefs} change={change} close={close} />}
    </section>
  )
}
