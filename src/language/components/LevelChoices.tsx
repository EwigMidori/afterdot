import { courses, type Language } from '../courses'
import './level-choices.css'

interface Props {
  profile: Language
  value: number
  choose: (level: number) => void
}

export function LevelChoices({ profile, value, choose }: Props) {
  const course = courses[profile]
  return (
    <fieldset className="level-choices">
      <legend>{course.label}水平</legend>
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
