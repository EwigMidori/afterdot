import './welcome.css'
import { useState } from 'react'
import darkMark from '../../design/icons/source/app-logo-rounded-dark.svg'
import lightMark from '../../design/icons/source/app-logo-rounded-light.svg'
import { LevelChoices } from '../language/components/LevelChoices'
import { supportsReadingTint } from '../language/tint'
import { LanguageChoices, type LanguagePair } from './LanguageChoices'

export interface WelcomeFocusOptions {
  soothing?: boolean
  readingTint?: 'beeline' | 'pos-calm'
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
  const [readingTint, setReadingTint] = useState<'off' | 'beeline' | 'pos-calm'>('off')
  const canDimWords = supportsReadingTint(profile)
  const effectiveTint = readingTint === 'pos-calm' && !canDimWords ? 'off' : readingTint
  const finish = (skip?: boolean) => {
    const focus: WelcomeFocusOptions = {}
    if (soothing) focus.soothing = true
    if (effectiveTint !== 'off') focus.readingTint = effectiveTint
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
          <summary>{english ? 'Optional reading aids (off by default)' : '可选阅读辅助（默认关闭）'}</summary>
          <div className="welcome-focus-list">
            <p className="welcome-focus-note">
              {english
                ? 'If long text feels tiring or hard to track, turn on what helps below. Everything stays off by default and can be changed anytime in reading settings.'
                : '如果长文容易看串行或累眼，可以按需打开下面的辅助选项。默认全部关闭，随时可在阅读设置里调整。'}
            </p>
            <label>
              <input type="checkbox" checked={soothing} onChange={(e) => setSoothing(e.target.checked)} />
              <span>
                <strong>{english ? 'Focus layout' : '专注排版'}</strong>
                <small>
                  {english
                    ? 'Shorter lines and wider spacing for easier long reads'
                    : '每行字更少、行间更宽松，长文读起来更轻松'}
                </small>
              </span>
            </label>
            <fieldset className="welcome-focus-radios">
              <legend>{english ? 'Reading guide' : '阅读辅助着色'}</legend>
              <label>
                <input
                  type="radio"
                  name="reading-tint"
                  value="off"
                  checked={effectiveTint === 'off'}
                  onChange={() => setReadingTint('off')}
                />
                <span>
                  <strong>{english ? 'Off' : '关闭'}</strong>
                  <small>{english ? 'Keep standard text color' : '保持原样文字颜色'}</small>
                </span>
              </label>
              <label>
                <input
                  type="radio"
                  name="reading-tint"
                  value="beeline"
                  checked={effectiveTint === 'beeline'}
                  onChange={() => setReadingTint('beeline')}
                />
                <span>
                  <strong>{english ? 'Line guide' : '换行防串行'}</strong>
                  <small>
                    {english
                      ? 'Matching colors guide your eye from one line to the next'
                      : '每行末尾和下一行开头用相近颜色，换行不容易看串行'}
                  </small>
                </span>
              </label>
              {canDimWords && (
                <label>
                  <input
                    type="radio"
                    name="reading-tint"
                    value="pos-calm"
                    checked={effectiveTint === 'pos-calm'}
                    onChange={() => setReadingTint('pos-calm')}
                  />
                  <span>
                    <strong>{english ? 'Dim common words' : '淡化小词'}</strong>
                    <small>
                      {english
                        ? 'Softens words like the, of, and so key words stand out'
                        : '把 the、of、and 这类常见小词变淡，先看到核心意思'}
                    </small>
                  </span>
                </label>
              )}
            </fieldset>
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
