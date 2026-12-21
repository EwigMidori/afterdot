import { t } from '../language/pairs'
import { supportsReadingTint } from '../language/tint'
import './appearance.css'
import { Check, ChevronLeft } from 'lucide-react'
import { useRef, useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
import type { Preferences } from '../library/data'
import { ChoiceSwitch } from './ChoiceSwitch'
import { FontChoices } from './fonts/FontChoices'
import { Paragraph } from './Paragraph'
import { TypeSlider } from './TypeSlider'
import { themes } from './themes'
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
              {(['light', 'paper', 'sage', 'mist', 'dark'] as const).map((key) => (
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
              label={t('纯净阅读', 'Plain text')}
              detail={
                prefs.profile === 'ja'
                  ? t('隐藏难词提示和自动注音', 'Hide difficult word hints and automatic furigana')
                  : t('隐藏正文中的难词提示', 'Hide difficult word hints')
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
              detail={t(
                '显示本地词典和样章中的简短释义',
                'Show short definitions from the offline dictionary and sample books',
              )}
              checked={!prefs.pure && Boolean(prefs.inlineGloss)}
              toggle={(inlineGloss) => change({ inlineGloss, pure: false })}
            />
            <ChoiceSwitch
              label={t('舒缓专注排版', 'Calm focus layout')}
              detail={t(
                '缩短行宽、放宽行距和段距并左对齐，调整行宽、行距或段距后自动解除',
                'Shorter line length, wider spacing and left alignment; adjusting width, line height or paragraph gap exits automatically',
              )}
              checked={soothing}
              toggle={toggleSoothing}
            />
            <ChoiceSwitch
              label={t('行渐变追踪（BeeLine · 试点）', 'Line gradient (BeeLine · Pilot)')}
              detail={t(
                '为可见行首尾添加低饱和过渡字色，辅助换行追踪；与英文虚词退后互斥',
                'Add subtle edge-to-edge color transitions on visible lines; mutually exclusive with softened function words',
              )}
              checked={!prefs.pure && prefs.readingTint === 'beeline'}
              toggle={(enabled) => change({ readingTint: enabled ? 'beeline' : 'off', pure: false })}
            />
            {supportsReadingTint(prefs.profile) && (
              <ChoiceSwitch
                label={t('英文虚词退后', 'Soften function words')}
                detail={t(
                  '仅淡化无歧义冠词、介词、连词和代词，兼类词保持原色',
                  'Subtly dim unambiguous articles, prepositions, conjunctions and pronouns',
                )}
                checked={!prefs.pure && prefs.readingTint === 'pos-calm'}
                toggle={(enabled) => change({ readingTint: enabled ? 'pos-calm' : 'off', pure: false })}
              />
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
