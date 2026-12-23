import { t } from '../language/pairs'
import { supportsReadingTint } from '../language/tint'
import './appearance.css'
import { Check, ChevronLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { readingCopy } from '../extensions/host'
import type { Preferences } from '../library/data'
import { ChoiceSwitch } from './ChoiceSwitch'
import { FontChoices } from './fonts/FontChoices'
import { Paragraph } from './Paragraph'
import { TypeSlider } from './TypeSlider'
import { isDarkTheme, themes } from './themes'
import {
  defaultTypography,
  hasBookStyle,
  matchesSoothingTypography,
  pickSoothingFields,
  type SoothingFields,
  scopePatch,
  soothingTypography,
  type Typography,
  typographyFor,
  typographyPatch,
} from './typography'
import { usePaperFade } from './usePaperFade'

export interface SettingsProps {
  prefs: Preferences
  change: (prefs: Partial<Preferences>) => void
}
interface Props extends SettingsProps {
  close: () => void
  bookId?: string
  preview?: (draft?: Partial<Typography>) => void
}
const pages = ['fonts', 'paragraph', 'reading'] as const
const pageTitles = {
  fonts: t('字体', 'Fonts'),
  paragraph: t('段落', 'Paragraph'),
  reading: t('阅读方式', 'Reading'),
}
const furiganaChoices = [
  ['off', t('关闭', 'Off')],
  ['difficult', t('难词', 'Difficult')],
  ['all', t('全部', 'All')],
] as const

export function Appearance({ prefs, change, close, bookId, preview }: Props) {
  const paperFade = usePaperFade()
  const [page, open] = useState<(typeof pages)[number]>()
  const previousLayout = useRef<Map<string, SoothingFields>>(new Map())
  const back = () => open(undefined)
  const style = typographyFor(prefs, bookId)
  const apply = (patch: Partial<Typography>) => change(typographyPatch(prefs, bookId, patch))
  const local = hasBookStyle(prefs, bookId)
  const scopeKey = local && bookId ? `book:${bookId}` : `profile:${prefs.profile}`
  const soothing = matchesSoothingTypography(style, prefs.profile)
  const toggleSoothing = (enabled: boolean) => {
    if (enabled) {
      previousLayout.current.set(scopeKey, pickSoothingFields(style))
      apply(soothingTypography(prefs.profile))
      return
    }
    const saved = previousLayout.current.get(scopeKey)
    previousLayout.current.delete(scopeKey)
    apply(saved ?? pickSoothingFields(defaultTypography(prefs.profile)))
  }
  const sliders = { apply, preview }
  const heading = (
    <div className="type-header">
      {page && (
        <button type="button" aria-label={t('返回排版', 'Back to layout')} onClick={back}>
          <ChevronLeft size={20} />
        </button>
      )}
      <h2>{page ? pageTitles[page] : t('排版', 'Layout')}</h2>
      {bookId && page !== 'reading' && (
        <button
          type="button"
          className="type-scope"
          role="switch"
          aria-checked={local}
          onClick={() => change(scopePatch(prefs, bookId, !local))}
        >
          {t('仅本书', 'This book only')}
          <span className="switch-track" />
        </button>
      )}
    </div>
  )
  return (
    <Dialog
      title={page ? pageTitles[page] : t('阅读设置', 'Reading settings')}
      heading={heading}
      close={close}
      back={page ? back : close}
    >
      <div className="type-panel" ref={paperFade}>
        {!page && (
          <>
            <TypeSlider kind="fontSize" value={style.fontSize} {...sliders} />
            <div className="type-pair">
              <div className="type-side">
                <TypeSlider kind="side" value={style.side} {...sliders} />
              </div>
              <div className="type-width">
                <TypeSlider kind="width" value={style.width} {...sliders} />
              </div>
              <TypeSlider kind="lineHeight" value={style.lineHeight} {...sliders} />
            </div>
            <div className="type-row">
              {pages.map((name) => (
                <button type="button" key={name} onClick={() => open(name)}>
                  {pageTitles[name]}
                </button>
              ))}
            </div>
            <div className="type-swatches">
              {(['light', 'paper', 'sage', 'mist', 'dark', 'oled'] as const).map((key) => (
                <button
                  type="button"
                  key={key}
                  aria-label={themes[key].name}
                  title={themes[key].name}
                  aria-pressed={prefs.theme === key}
                  onClick={() => change({ theme: key })}
                >
                  <span data-theme={key}>{prefs.theme === key && <Check size={17} />}</span>
                </button>
              ))}
            </div>
            {isDarkTheme(prefs.theme) && (
              <fieldset className="tint-group" aria-label={t('夜间插图', 'Night images')}>
                <legend>{t('夜间插图', 'Night images')}</legend>
                <div className="tint-options">
                  {(
                    [
                      ['original', t('原样', 'Original')],
                      ['dim', t('柔暗', 'Dim')],
                      ['invert', t('反色', 'Invert')],
                    ] as const
                  ).map(([mode, label]) => (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={(prefs.nightImages ?? 'dim') === mode}
                      onClick={() => change({ nightImages: mode })}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              </fieldset>
            )}
          </>
        )}
        {page === 'fonts' && (
          <FontChoices profile={prefs.profile} face={style.face} select={(face) => apply({ face })} />
        )}
        {page === 'paragraph' && (
          <Paragraph
            style={style}
            {...sliders}
            reset={() => apply(local ? typographyFor(prefs) : defaultTypography(prefs.profile))}
          />
        )}
        {page === 'reading' && (
          <>
            <div className="type-row">
              <button
                type="button"
                aria-pressed={prefs.flow === 'paginated'}
                onClick={() => change({ flow: 'paginated' })}
              >
                {t('水平分页', 'Pages')}
              </button>
              <button
                type="button"
                aria-pressed={prefs.flow === 'scrolled'}
                onClick={() => change({ flow: 'scrolled' })}
              >
                {t('连续滚动', 'Scrolling')}
              </button>
            </div>
            <ChoiceSwitch
              label={t('纯净阅读', 'Pure reading')}
              detail={
                prefs.profile === 'ja'
                  ? t(
                      '隐藏难词提示、自动注音和文字辅助，还原纯净书页',
                      'Hide word hints, automatic furigana and reading guides for a clean page',
                    )
                  : t(
                      '隐藏难词提示和文字辅助，还原纯净书页',
                      'Hide word hints and reading guides for a clean page',
                    )
              }
              checked={prefs.pure}
              toggle={(pure) => change(pure && prefs.inlineGloss ? { pure, inlineGloss: false } : { pure })}
            />
            {prefs.profile === 'ja' && (
              <fieldset className="type-row" aria-label={t('汉字注音', 'Furigana')}>
                <span>{t('汉字注音', 'Furigana')}</span>
                {furiganaChoices.map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-label={mode === 'off' ? t('关闭注音', 'Turn off furigana') : label}
                    aria-pressed={prefs.furigana === mode}
                    onClick={() => change({ furigana: mode, pure: mode === 'off' && prefs.pure })}
                  >
                    {label}
                  </button>
                ))}
              </fieldset>
            )}
            <ChoiceSwitch
              label={t('行间释义', 'Inline meanings')}
              detail={readingCopy.inlineGlossDetail(prefs)}
              checked={!prefs.pure && Boolean(prefs.inlineGloss)}
              toggle={(inlineGloss) => change({ inlineGloss, pure: false })}
            />
            <ChoiceSwitch
              label={t('专注排版', 'Focus layout')}
              detail={t(
                '每行字更少、行间更宽松，长文读起来更轻松',
                'Shorter lines and wider spacing for easier long reads',
              )}
              checked={soothing}
              toggle={toggleSoothing}
            />
            <fieldset className="tint-group" aria-label={t('阅读辅助着色', 'Reading guide')}>
              <legend>{t('阅读辅助着色', 'Reading guide')}</legend>
              <div className="tint-options">
                {(
                  [
                    ['off', t('关闭', 'Off')],
                    ['beeline', t('换行防串行', 'Line guide')],
                    ...(supportsReadingTint(prefs.profile)
                      ? ([['pos-calm', t('淡化小词', 'Dim common words')]] as const)
                      : []),
                  ] as const
                ).map(([mode, label]) => {
                  const selected = (prefs.pure ? 'off' : prefs.readingTint) === mode
                  return (
                    <button
                      key={mode}
                      type="button"
                      aria-pressed={selected}
                      onClick={() =>
                        change(mode === 'off' ? { readingTint: 'off' } : { readingTint: mode, pure: false })
                      }
                    >
                      {label}
                    </button>
                  )
                })}
              </div>
              <p className="tint-detail">
                {(prefs.pure ? 'off' : prefs.readingTint) === 'beeline'
                  ? t(
                      '每行末尾和下一行开头用相近颜色，换行不容易看串行',
                      'Matching colors guide your eye from one line to the next',
                    )
                  : (prefs.pure ? 'off' : prefs.readingTint) === 'pos-calm'
                    ? t(
                        '把 the、of、and 这类常见小词变淡，先看到核心意思',
                        'Softens words like the, of, and so key words stand out',
                      )
                    : t('保持原样文字颜色', 'Keep standard text color')}
              </p>
            </fieldset>
          </>
        )}
      </div>
    </Dialog>
  )
}
