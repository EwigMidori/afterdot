import './welcome.css'
import { useState } from 'react'
import darkMark from '../../design/icons/source/app-logo-rounded-dark.svg'
import lightMark from '../../design/icons/source/app-logo-rounded-light.svg'
import { LevelChoices } from '../language/components/LevelChoices'
import { supportsReadingTint } from '../language/tint'
import { LanguageChoices, type LanguagePair } from './LanguageChoices'

export interface WelcomeFocusOptions {
  soothing?: boolean
  readingTint?: 'pos-calm'
}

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
  start: (pair: LanguagePair, level: number, skip?: boolean, focus?: WelcomeFocusOptions) => void
  dark?: boolean
}) {
  const [pair, setPair] = useState<LanguagePair>({ profile: 'en', explanationLanguage: 'zh-Hans' })
  const { profile, explanationLanguage } = pair
  const english = explanationLanguage === 'en'
  const [levels, setLevels] = useState({ en: 3, ja: 3 })
  const [soothing, setSoothing] = useState(false)
  const [softenWords, setSoftenWords] = useState(false)
  const canSoften = supportsReadingTint(profile)
  const finish = (skip?: boolean) => {
    const focus: WelcomeFocusOptions = {}
    if (soothing) focus.soothing = true
    if (canSoften && softenWords) focus.readingTint = 'pos-calm'
    if (focus.soothing || focus.readingTint) start(pair, levels[profile], skip, focus)
    else if (skip) start(pair, levels[profile], true)
    else start(pair, levels[profile])
  }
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
        <details className="welcome-focus">
          <summary>{english ? 'Focus reading aids (off by default)' : '专注阅读辅助（默认关闭）'}</summary>
          <div className="welcome-focus-list">
            <label>
              <input type="checkbox" checked={soothing} onChange={(e) => setSoothing(e.target.checked)} />
              <span>
                <strong>{english ? 'Calm focus layout' : '舒缓专注排版'}</strong>
                <small>
                  {english
                    ? 'Shorter line width, wider spacing and left alignment'
                    : '更短行宽、宽松行距与段距，左对齐'}
                </small>
              </span>
            </label>
            {canSoften && (
              <label>
                <input
                  type="checkbox"
                  checked={softenWords}
                  onChange={(e) => setSoftenWords(e.target.checked)}
                />
                <span>
                  <strong>{english ? 'Soften function words' : '英文虚词退后'}</strong>
                  <small>
                    {english
                      ? 'Dim unambiguous articles, prepositions, conjunctions and pronouns'
                      : '仅淡化无歧义冠词、介词、连词和代词'}
                  </small>
                </span>
              </label>
            )}
          </div>
        </details>
        <div className="welcome-start">
          <button type="button" className="primary" onClick={() => finish()}>
            {english ? 'Start reading' : '开始阅读'}
          </button>
          <button type="button" onClick={() => finish(true)}>
            {english ? 'Skip guide' : '跳过引导'}
          </button>
        </div>
      </div>
    </main>
  )
}
