import { BookOpenText, Minus, Pause, Play, Plus, ScrollText, X } from 'lucide-react'
import type { RefObject } from 'react'
import { t } from '../../language/pairs'
import type { AutoReadMode } from '../hooks/useAutoRead'

interface AutoReadBarProps {
  mode: AutoReadMode
  paused: boolean
  dimmed: boolean
  speedRatio: number
  pageSeconds: number
  progressBarRef: RefObject<HTMLDivElement | null>
  canSlowDown: boolean
  canSpeedUp: boolean
  onTogglePause: () => void
  onSwitchMode: (mode: AutoReadMode) => void
  onAdjustSpeed: (delta: -1 | 1) => void
  onWake: () => void
  onClose: () => void
}

export function AutoReadBar({
  mode,
  paused,
  dimmed,
  speedRatio,
  pageSeconds,
  progressBarRef,
  canSlowDown,
  canSpeedUp,
  onTogglePause,
  onSwitchMode,
  onAdjustSpeed,
  onWake,
  onClose,
}: AutoReadBarProps) {
  const nextMode: AutoReadMode = mode === 'scroll' ? 'page' : 'scroll'
  const readout =
    mode === 'scroll' ? `${speedRatio.toFixed(1)}×` : t(`${pageSeconds}秒/页`, `${pageSeconds}s/p`)

  return (
    <>
      {mode === 'page' && (
        <div
          ref={progressBarRef}
          className="auto-read-line"
          aria-hidden="true"
          style={{ transform: 'scaleX(0)' }}
        />
      )}
      <section
        className="auto-read-bar"
        data-dimmed={dimmed ? 'true' : undefined}
        data-paused={paused ? 'true' : undefined}
        aria-label={t('自动阅读控制', 'Auto-read controls')}
        onPointerEnter={onWake}
        onPointerDown={onWake}
      >
        <button
          type="button"
          className="auto-read-mode"
          aria-label={
            nextMode === 'page'
              ? t('切换为定时翻页', 'Switch to timed page turn')
              : t('切换为连续滚屏', 'Switch to smooth scroll')
          }
          title={nextMode === 'page' ? t('定时翻页', 'Timed page turn') : t('连续滚屏', 'Smooth scroll')}
          onClick={() => onSwitchMode(nextMode)}
        >
          {mode === 'scroll' ? <ScrollText size={16} /> : <BookOpenText size={16} />}
        </button>
        <button
          type="button"
          aria-label={t('减慢速度', 'Slow down')}
          disabled={!canSlowDown}
          onClick={() => onAdjustSpeed(-1)}
        >
          <Minus size={15} />
        </button>
        <output className="auto-read-readout" aria-live="polite">
          {readout}
        </output>
        <button
          type="button"
          aria-label={t('加快速度', 'Speed up')}
          disabled={!canSpeedUp}
          onClick={() => onAdjustSpeed(1)}
        >
          <Plus size={15} />
        </button>
        <button
          type="button"
          className="auto-read-toggle"
          aria-label={paused ? t('继续自动阅读', 'Resume auto-read') : t('暂停自动阅读', 'Pause auto-read')}
          onClick={onTogglePause}
        >
          {paused ? <Play size={16} /> : <Pause size={16} />}
        </button>
        <button type="button" aria-label={t('关闭自动阅读', 'Close auto-read')} onClick={onClose}>
          <X size={16} />
        </button>
      </section>
    </>
  )
}
