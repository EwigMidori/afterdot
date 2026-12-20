import { Check } from 'lucide-react'
import { courses, type Language, languages } from '../language/courses'
import { type ExplanationLanguage, explanationLanguages, supportsPair } from '../language/pairs'
import './language-choices.css'

export interface LanguagePair {
  explanationLanguage: ExplanationLanguage
  profile: Language
}

interface Props {
  value: LanguagePair
  choose: (next: LanguagePair) => void
}

export function LanguageChoices({ value, choose }: Props) {
  const { explanationLanguage, profile } = value
  const english = explanationLanguage === 'en'
  return (
    <div className="language-choices">
      <fieldset>
        <legend>{english ? 'Interface and explanations' : '界面和解释语言'}</legend>
        <div className="explanation-options">
          {explanationLanguages.options.map((language) => (
            <button
              key={language}
              type="button"
              lang={language}
              aria-pressed={explanationLanguage === language}
              onClick={() =>
                choose({
                  explanationLanguage: language,
                  profile: supportsPair(language, profile) ? profile : 'ja',
                })
              }
            >
              {language === 'en' ? 'English' : '简体中文'}
            </button>
          ))}
        </div>
      </fieldset>
      <fieldset>
        <legend>{english ? 'Language to learn' : '学习语言'}</legend>
        <div className="profiles">
          {languages.options
            .filter((id) => supportsPair(explanationLanguage, id))
            .map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={profile === id}
                onClick={() => choose({ explanationLanguage, profile: id })}
              >
                {english ? 'Japanese' : courses[id].label}
                <span lang={id}>{courses[id].localName}</span>
                {profile === id && <Check aria-hidden="true" className="choice-check" />}
              </button>
            ))}
        </div>
      </fieldset>
    </div>
  )
}
