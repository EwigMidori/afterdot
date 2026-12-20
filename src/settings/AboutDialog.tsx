import { BookOpenCheck, ChevronLeft, CodeXml, Languages, ShieldCheck } from 'lucide-react'
import { type ReactNode, useLayoutEffect, useRef, useState } from 'react'
import { version } from '../../package.json'
import { Dialog } from '../components/ui/Dialog'
import { t } from '../language/pairs'
import { Brand } from '../onboarding/Welcome'
import { AboutNotes } from './AboutNotes'
import { Credits, LicenseText, type Notice } from './Credits'
import { SettingsGroup, SettingsRow } from './SettingsRow'
import './about.css'

const titles = {
  about: t('关于句末', 'About Afterdot'),
  help: t('阅读帮助', 'Reading help'),
  privacy: t('隐私说明', 'Privacy'),
  credits: t('开源项目与鸣谢', 'Open source & credits'),
  dictionaries: t('词典来源与许可', 'Dictionary licenses'),
}

interface Props {
  dark: boolean
  privacy: boolean
  edition?: string
  legal?: ReactNode
  close: () => void
}

export function AboutDialog({ dark, privacy, legal, close, edition }: Props) {
  const [page, show] = useState<keyof typeof titles>(privacy ? 'privacy' : 'about')
  const [notice, read] = useState<Notice>()
  const root = privacy || page === 'about'
  const title = notice?.title ?? titles[page]
  const heading = useRef<HTMLHeadingElement>(null)
  const back = () => {
    if (notice) read(undefined)
    else if (root) close()
    else show('about')
  }
  useLayoutEffect(() => {
    const node = heading.current
    const dialog = node?.closest('dialog')
    if (dialog && dialog.getAttribute('aria-label') === title) {
      dialog.scrollTop = 0
      node?.focus({ preventScroll: true })
    }
  }, [title])
  return (
    <Dialog
      title={title}
      close={close}
      back={back}
      heading={
        <>
          {!root && (
            <button type="button" className="icon about-back" aria-label={t('返回', 'Back')} onClick={back}>
              <ChevronLeft />
            </button>
          )}
          <h2 className="about-title" ref={heading} tabIndex={-1}>
            {title}
          </h2>
        </>
      }
    >
      <div className="about-body">
        {notice ? (
          <LicenseText notice={notice} />
        ) : page === 'about' ? (
          <>
            <div className="about-identity">
              <Brand dark={dark} />
              <p>
                {t('版本', 'Version')} {version}
                {edition && ` · ${edition}`}
              </p>
            </div>
            <SettingsGroup>
              <SettingsRow icon={BookOpenCheck} label={titles.help} onClick={() => show('help')} />
              {legal ?? (
                <SettingsRow icon={ShieldCheck} label={titles.privacy} onClick={() => show('privacy')} />
              )}
            </SettingsGroup>
            <SettingsGroup>
              <SettingsRow icon={CodeXml} label={titles.credits} onClick={() => show('credits')} />
              <SettingsRow
                icon={Languages}
                label={titles.dictionaries}
                onClick={() => show('dictionaries')}
              />
            </SettingsGroup>
            <p className="about-brand-note">
              {t(
                'Afterdot、句末名称和标志的权利由原权利人保留。',
                'The Afterdot and 句末 names and logos belong to their respective owners.',
              )}
            </p>
          </>
        ) : page === 'credits' || page === 'dictionaries' ? (
          <Credits page={page} read={read} />
        ) : (
          <AboutNotes page={page} />
        )}
      </div>
    </Dialog>
  )
}
