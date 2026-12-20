import './appearance.css'
import { Check, ChevronLeft } from 'lucide-react'
import { useState } from 'react'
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
  scopePatch,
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
const pages = ['字体', '段落', '阅读方式'] as const
const furiganaChoices = [
  ['off', '关闭'],
  ['difficult', '难词'],
  ['all', '全部'],
] as const

export function Appearance({ prefs, change, close, bookId, preview }: Props) {
  const paperFade = usePaperFade()
  const [page, open] = useState<(typeof pages)[number]>()
  const back = () => open(undefined)
  const style = typographyFor(prefs, bookId)
  const apply = (patch: Partial<Typography>) => change(typographyPatch(prefs, bookId, patch))
  const local = hasBookStyle(prefs, bookId)
  const sliders = { apply, preview }
  const heading = (
    <div className="type-header">
      {page && (
        <button type="button" aria-label="返回排版" onClick={back}>
          <ChevronLeft size={20} />
        </button>
      )}
      <h2>{page ?? '排版'}</h2>
      {bookId && page !== '阅读方式' && (
        <button
          type="button"
          className="type-scope"
          role="switch"
          aria-checked={local}
          onClick={() => change(scopePatch(prefs, bookId, !local))}
        >
          仅本书
          <span className="switch-track" />
        </button>
      )}
    </div>
  )
  return (
    <Dialog title={page ?? '阅读设置'} heading={heading} close={close} back={page ? back : close}>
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
                  {name}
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
        {page === '字体' && (
          <FontChoices profile={prefs.profile} face={style.face} select={(face) => apply({ face })} />
        )}
        {page === '段落' && (
          <Paragraph
            style={style}
            {...sliders}
            reset={() => apply(local ? typographyFor(prefs) : defaultTypography(prefs.profile))}
          />
        )}
        {page === '阅读方式' && (
          <>
            <div className="type-row">
              <button
                type="button"
                aria-pressed={prefs.flow === 'paginated'}
                onClick={() => change({ flow: 'paginated' })}
              >
                水平分页
              </button>
              <button
                type="button"
                aria-pressed={prefs.flow === 'scrolled'}
                onClick={() => change({ flow: 'scrolled' })}
              >
                连续滚动
              </button>
            </div>
            <ChoiceSwitch
              label="纯净阅读"
              detail={prefs.profile === 'ja' ? '隐藏难词提示和自动注音' : '隐藏正文中的难词提示'}
              checked={prefs.pure}
              toggle={(pure) => change(pure && prefs.inlineGloss ? { pure, inlineGloss: false } : { pure })}
            />
            {prefs.profile === 'ja' && (
              <fieldset className="type-row" aria-label="汉字注音">
                <span>汉字注音</span>
                {furiganaChoices.map(([mode, label]) => (
                  <button
                    key={mode}
                    type="button"
                    aria-label={mode === 'off' ? '关闭注音' : label}
                    aria-pressed={prefs.furigana === mode}
                    onClick={() => change({ furigana: mode, pure: mode === 'off' && prefs.pure })}
                  >
                    {label}
                  </button>
                ))}
              </fieldset>
            )}
            <ChoiceSwitch
              label="行间释义"
              detail="显示本地词典和样章中的简短释义"
              checked={!prefs.pure && Boolean(prefs.inlineGloss)}
              toggle={(inlineGloss) => change({ inlineGloss, pure: false })}
            />
          </>
        )}
      </div>
    </Dialog>
  )
}
