import { courses, type Language } from '../courses'
import { t } from '../pairs'
import './level-choices.css'

interface Props {
  legend?: string
  profile: Language
  value: number
  choose: (level: number) => void
}

export function LevelChoices({ profile, value, choose, legend }: Props) {
  const course = courses[profile]
  return (
    <fieldset className="level-choices">
      <legend>{legend ?? t(`${course.label}水平`, `${course.label} level`)}</legend>
      <div>
        {course.levels.map((label, i) => (
          <button key={label} type="button" aria-pressed={value === i + 1} onClick={() => choose(i + 1)}>
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  )
}
