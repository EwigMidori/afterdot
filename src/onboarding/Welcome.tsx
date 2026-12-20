import './welcome.css'
import { Check } from 'lucide-react'
import { useState } from 'react'
import darkMark from '../../design/icons/source/app-logo-rounded-dark.svg'
import lightMark from '../../design/icons/source/app-logo-rounded-light.svg'
import { LevelChoices } from '../language/components/LevelChoices'
import { courses, type Language, languages } from '../language/courses'

export const profiles = { en: courses.en.label, ja: courses.ja.label }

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
  start: (p: Language, level: number, skip?: boolean) => void
  dark?: boolean
}) {
  const [profile, setProfile] = useState<Language>('en')
  const [levels, setLevels] = useState({ en: 3, ja: 3 })
  return (
    <main className="welcome">
      <section>
        <Brand dark={dark} />
        <h1>你想读哪种语言？</h1>
      </section>
      <div className="welcome-actions">
        <div className="profiles">
          {languages.options.map((id) => (
            <button type="button" key={id} aria-pressed={profile === id} onClick={() => setProfile(id)}>
              {profiles[id]} <span>{courses[id].localName}</span>
              {profile === id && <Check className="choice-check" />}
            </button>
          ))}
        </div>
        <LevelChoices
          profile={profile}
          value={levels[profile]}
          choose={(level) => setLevels({ ...levels, [profile]: level })}
        />
        <div className="welcome-start">
          <button type="button" className="primary" onClick={() => start(profile, levels[profile])}>
            开始阅读
          </button>
          <button type="button" onClick={() => start(profile, levels[profile], true)}>
            跳过引导
          </button>
        </div>
      </div>
    </main>
  )
}
