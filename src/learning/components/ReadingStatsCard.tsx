import { ChevronDown } from 'lucide-react'
import { useEffect, useMemo, useState } from 'react'
import type { Language } from '../../language/courses'
import { t } from '../../language/pairs'
import { type DailyGoal, dailyGoalSchema } from '../../library/data'
import {
  type DailyReadingSummary,
  type ReadingActivity,
  readStoredReadingActivity,
  summarizeDailyReading,
  summarizeReadingTotals,
} from '../../library/storage/activity'
import { ACTIVITY_EVENT, localDateString } from '../../reader/hooks/useReadingTracker'
import type { Word } from '../word'
import './reading-stats.css'

const GOAL_STORAGE_KEY = 'afterdot:daily-goal'
const MINUTE_PRESETS = [15, 30, 60] as const
const WORD_PRESETS = [500, 1000, 2000] as const

export function formatReadingDuration(seconds: number): string {
  const safe = Math.max(0, Math.round(seconds))
  if (safe < 60) return t(`${safe} 秒`, `${safe}s`)
  const minutes = Math.floor(safe / 60)
  if (minutes < 60) return t(`${minutes} 分钟`, `${minutes}m`)
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return rest ? t(`${hours} 小时 ${rest} 分`, `${hours}h ${rest}m`) : t(`${hours} 小时`, `${hours}h`)
}

function addDays(dateStr: string, offset: number): string {
  const [y, m, d] = dateStr.split('-').map(Number)
  const dt = new Date(y, m - 1, d + offset)
  return localDateString(dt)
}

export interface HeatmapDay {
  date: string
  seconds: number
  level: 0 | 1 | 2 | 3 | 4
}

export function buildHeatmapDays(
  daily: readonly DailyReadingSummary[],
  today: string,
  count = 90,
): HeatmapDay[] {
  const map = new Map(daily.map((item) => [item.date, item.seconds]))
  const days: HeatmapDay[] = []
  for (let i = count - 1; i >= 0; i--) {
    const date = addDays(today, -i)
    const seconds = map.get(date) ?? 0
    const level: HeatmapDay['level'] =
      seconds <= 0 ? 0 : seconds < 300 ? 1 : seconds < 900 ? 2 : seconds < 1800 ? 3 : 4
    days.push({ date, seconds, level })
  }
  return days
}

export function computeGoalSummary(
  daily: readonly DailyReadingSummary[],
  goal: DailyGoal | undefined,
  profile: Language,
  today: string,
) {
  if (!goal?.enabled || goal.target <= 0) return null
  const byDate = new Map(daily.map((item) => [item.date, item]))
  const metricOf = (entry?: DailyReadingSummary) => {
    if (!entry) return 0
    if (goal.mode === 'minutes') return entry.seconds / 60
    return profile === 'en' ? entry.enWords : entry.jaChars
  }
  const current = metricOf(byDate.get(today))
  const ratio = Math.min(1, current / goal.target)
  const met = current >= goal.target

  let streak = 0
  let cursor = met ? today : addDays(today, -1)
  for (let i = 0; i < 365; i++) {
    if (metricOf(byDate.get(cursor)) >= goal.target) {
      streak++
      cursor = addDays(cursor, -1)
    } else break
  }
  return { current, target: goal.target, ratio, met, streak, mode: goal.mode }
}

function readStoredGoal(): DailyGoal | undefined {
  try {
    const raw = window.localStorage.getItem(GOAL_STORAGE_KEY)
    if (raw) {
      const parsed = dailyGoalSchema.safeParse(JSON.parse(raw))
      if (parsed.success) return parsed.data
    }
    const prefsRaw = window.localStorage.getItem('prefs')
    if (prefsRaw) {
      const parsed = JSON.parse(prefsRaw) as { dailyGoal?: unknown }
      const checked = dailyGoalSchema.safeParse(parsed.dailyGoal)
      if (checked.success) return checked.data
    }
  } catch {
    return undefined
  }
  return undefined
}

function saveStoredGoal(goal: DailyGoal) {
  try {
    window.localStorage.setItem(GOAL_STORAGE_KEY, JSON.stringify(goal))
  } catch {
    // Ignore storage quota or restricted-mode errors.
  }
}

function readActiveProfile(): Language {
  try {
    const prefsRaw = window.localStorage.getItem('prefs')
    if (prefsRaw) {
      const parsed = JSON.parse(prefsRaw) as { profile?: unknown }
      if (parsed.profile === 'ja' || parsed.profile === 'en') return parsed.profile
    }
  } catch {
    return 'en'
  }
  return 'en'
}

interface ReadingStatsCardProps {
  words: readonly Word[]
  profile?: Language
  activity?: ReadingActivity
  dailyGoal?: DailyGoal
  onChangeDailyGoal?: (goal: DailyGoal) => void
  today?: string
}

export function ReadingStatsCard({
  words,
  profile: profileProp,
  activity: activityProp,
  dailyGoal: goalProp,
  onChangeDailyGoal,
  today = localDateString(),
}: ReadingStatsCardProps) {
  const [storedActivity, setStoredActivity] = useState<ReadingActivity>([])
  const [storedGoal, setStoredGoal] = useState<DailyGoal | undefined>(() => readStoredGoal())
  const [detailsOpen, setDetailsOpen] = useState(false)
  const [goalOpen, setGoalOpen] = useState(false)
  const [customTarget, setCustomTarget] = useState('')

  const profile = profileProp ?? readActiveProfile()
  const activity = activityProp ?? storedActivity
  const goal = goalProp ?? storedGoal

  useEffect(() => {
    if (activityProp !== undefined) return
    let active = true
    const load = () => {
      void readStoredReadingActivity()
        .then((next) => {
          if (active) setStoredActivity(next)
        })
        .catch(() => {
          if (active) setStoredActivity([])
        })
    }
    load()
    window.addEventListener(ACTIVITY_EVENT, load)
    window.addEventListener('afterdot:library-restored', load)
    return () => {
      active = false
      window.removeEventListener(ACTIVITY_EVENT, load)
      window.removeEventListener('afterdot:library-restored', load)
    }
  }, [activityProp])

  const daily = useMemo(() => summarizeDailyReading(activity), [activity])
  const todayTotals = useMemo(
    () => summarizeReadingTotals(activity, { from: today, to: today }),
    [activity, today],
  )
  const weekTotals = useMemo(
    () => summarizeReadingTotals(activity, { from: addDays(today, -6), to: today }),
    [activity, today],
  )
  const allTotals = useMemo(() => summarizeReadingTotals(activity), [activity])
  const heatmap = useMemo(() => buildHeatmapDays(daily, today, 90), [daily, today])
  const goalSummary = useMemo(
    () => computeGoalSummary(daily, goal, profile, today),
    [daily, goal, profile, today],
  )

  const learningCount = words.filter((word) => word.status === 'learning').length
  const knownCount = words.filter((word) => word.status === 'known').length
  const trackedTotal = learningCount + knownCount
  const knownRatio = trackedTotal ? Math.round((knownCount / trackedTotal) * 100) : 0
  const totalUnits = profile === 'en' ? allTotals.enWords : allTotals.jaChars

  const updateGoal = (next: DailyGoal) => {
    if (onChangeDailyGoal) onChangeDailyGoal(next)
    else {
      saveStoredGoal(next)
      setStoredGoal(next)
    }
  }

  const presets = goal?.mode === 'words' ? WORD_PRESETS : MINUTE_PRESETS
  const ringCircumference = 2 * Math.PI * 13

  return (
    <section className="reading-stats" aria-label={t('阅读统计', 'Reading stats')}>
      <div className="reading-stats-head">
        <h2>{t('阅读统计', 'Reading stats')}</h2>
        <div className="reading-stats-toggles">
          <button
            type="button"
            className="reading-stats-goal-toggle"
            aria-expanded={detailsOpen}
            onClick={() => setDetailsOpen((open) => !open)}
          >
            {t('近 90 天', '90 days')}
            <ChevronDown size={14} />
          </button>
          <button
            type="button"
            className="reading-stats-goal-toggle"
            aria-expanded={goalOpen}
            onClick={() => setGoalOpen((open) => !open)}
          >
            {t('每日目标', 'Daily goal')}
            <ChevronDown size={14} />
          </button>
        </div>
      </div>

      <div className="reading-stats-grid">
        <div className="reading-stat">
          <span>{t('今日 / 本周', 'Today / Week')}</span>
          <strong>{formatReadingDuration(todayTotals.seconds)}</strong>
          <small>
            {t(
              `本周 ${formatReadingDuration(weekTotals.seconds)}`,
              `Week ${formatReadingDuration(weekTotals.seconds)}`,
            )}
          </small>
        </div>
        <div className="reading-stat">
          <span>{profile === 'en' ? t('累计英文词数', 'Words read') : t('累计日文字数', 'Chars read')}</span>
          <strong>{totalUnits.toLocaleString()}</strong>
          <small>{t(`共阅读 ${allTotals.days} 天`, `${allTotals.days} days active`)}</small>
        </div>
        <div className="reading-stat" style={{ gridColumn: '1 / -1' }}>
          <span>{t('生词掌握进度', 'Vocabulary progress')}</span>
          <small>
            {t(
              `学习中 ${learningCount} · 已掌握 ${knownCount}（${knownRatio}%）`,
              `Learning ${learningCount} · Mastered ${knownCount} (${knownRatio}%)`,
            )}
          </small>
          <div className="reading-vocab-bar" aria-hidden="true">
            <span style={{ width: `${knownRatio}%` }} />
          </div>
        </div>
      </div>

      {detailsOpen && (
        <div className="reading-heatmap-wrap">
          <div className="reading-heatmap-label">
            <span>{t('近 90 天', 'Last 90 days')}</span>
            <span>{t('少 → 多', 'Less → More')}</span>
          </div>
          <div
            className="reading-heatmap"
            role="img"
            aria-label={t('近 90 天阅读热力图', '90-day reading heatmap')}
          >
            {heatmap.map((day) => {
              const label = `${day.date} · ${formatReadingDuration(day.seconds)}`
              return (
                <span key={day.date} className="reading-heat-cell" data-level={day.level} title={label} />
              )
            })}
          </div>
        </div>
      )}

      {goalSummary && (
        <div className="reading-goal-row" data-met={goalSummary.met}>
          <svg className="reading-goal-ring" viewBox="0 0 34 34" aria-hidden="true">
            <circle className="track" cx="17" cy="17" r="13" />
            <circle
              className="fill"
              cx="17"
              cy="17"
              r="13"
              strokeDasharray={ringCircumference}
              strokeDashoffset={ringCircumference * (1 - goalSummary.ratio)}
            />
          </svg>
          <div>
            <strong>
              {goalSummary.mode === 'minutes'
                ? `${Math.floor(goalSummary.current)} / ${goalSummary.target} ${t('分钟', 'min')}`
                : `${Math.floor(goalSummary.current)} / ${goalSummary.target} ${profile === 'en' ? t('词', 'words') : t('字', 'chars')}`}
            </strong>
            <span>
              {' · '}
              {goalSummary.met ? t('今日已达标', 'Goal reached') : t('今日进行中', 'In progress')}
              {goalSummary.streak > 0
                ? t(` · 连续 ${goalSummary.streak} 天`, ` · ${goalSummary.streak}-day streak`)
                : ''}
            </span>
          </div>
        </div>
      )}

      {goalOpen && (
        <div className="reading-goal-editor">
          <fieldset className="reading-goal-modes" aria-label={t('目标模式', 'Goal mode')}>
            <button
              type="button"
              aria-pressed={!goal?.enabled}
              onClick={() =>
                updateGoal({ enabled: false, mode: goal?.mode ?? 'minutes', target: goal?.target ?? 15 })
              }
            >
              {t('关闭', 'Off')}
            </button>
            <button
              type="button"
              aria-pressed={Boolean(goal?.enabled && goal.mode === 'minutes')}
              onClick={() =>
                updateGoal({
                  enabled: true,
                  mode: 'minutes',
                  target: goal?.mode === 'minutes' ? goal.target : 15,
                })
              }
            >
              {t('按分钟', 'Minutes')}
            </button>
            <button
              type="button"
              aria-pressed={Boolean(goal?.enabled && goal.mode === 'words')}
              onClick={() =>
                updateGoal({
                  enabled: true,
                  mode: 'words',
                  target: goal?.mode === 'words' ? goal.target : 500,
                })
              }
            >
              {t('按字数', 'Words')}
            </button>
          </fieldset>

          {goal?.enabled && (
            <>
              <div className="reading-goal-presets">
                {presets.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    aria-pressed={goal.target === preset}
                    onClick={() => updateGoal({ ...goal, target: preset })}
                  >
                    {goal.mode === 'minutes' ? t(`${preset} 分钟`, `${preset} min`) : `${preset}`}
                  </button>
                ))}
              </div>
              <form
                className="reading-goal-custom"
                onSubmit={(event) => {
                  event.preventDefault()
                  const value = Number.parseInt(customTarget, 10)
                  if (Number.isFinite(value) && value >= 1 && value <= 100_000) {
                    updateGoal({ ...goal, target: value })
                    setCustomTarget('')
                  }
                }}
              >
                <input
                  type="number"
                  min={1}
                  max={100000}
                  aria-label={t('自定义目标', 'Custom target')}
                  placeholder={String(goal.target)}
                  value={customTarget}
                  onChange={(event) => setCustomTarget(event.currentTarget.value)}
                />
                <button type="submit" className="secondary">
                  {t('应用', 'Set')}
                </button>
              </form>
            </>
          )}
        </div>
      )}
    </section>
  )
}
