import './welcome.css'
import { useState } from 'react'
import darkMark from '../../design/icons/source/app-logo-rounded-dark.svg'
import lightMark from '../../design/icons/source/app-logo-rounded-light.svg'
import { LevelChoices } from '../language/components/LevelChoices'
import { LanguageChoices, type LanguagePair } from './LanguageChoices'

export function Brand({ dark = false }: { dark?: boolean }) {
  return (
    <div className="brand">
      <img src={dark ? darkMark : lightMark} alt="" width="36" height="36" />
      Afterdot
    </div>
  )
}

export function Welcome({
  start,
  dark,
}: {
  start: (pair: LanguagePair, level: number, skip?: boolean) => void
  dark?: boolean
}) {
  const [pair, setPair] = useState<LanguagePair>({ profile: 'en', explanationLanguage: 'zh-Hans' })
  const { profile, explanationLanguage } = pair
  const english = explanationLanguage === 'en'
  const [levels, setLevels] = useState({ en: 3, ja: 3 })
  return (
    <main className="welcome" lang={explanationLanguage}>
      <section>
        <Brand dark={dark} />
        <h1>{english ? 'Choose your languages' : '你想读哪种语言？'}</h1>
      </section>
      <div className="welcome-actions">
        <LanguageChoices value={pair} choose={setPair} />
        <LevelChoices
          legend={english ? 'Japanese level' : undefined}
          profile={profile}
          value={levels[profile]}
          choose={(level) => setLevels({ ...levels, [profile]: level })}
        />
        <div className="welcome-start">
          <button type="button" className="primary" onClick={() => start(pair, levels[profile])}>
            {english ? 'Start reading' : '开始阅读'}
          </button>
          <button type="button" onClick={() => start(pair, levels[profile], true)}>
            {english ? 'Skip guide' : '跳过引导'}
          </button>
        </div>
      </div>
    </main>
  )
}
