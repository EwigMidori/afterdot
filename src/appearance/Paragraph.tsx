import { t } from '../language/pairs'
import { type SliderActions, TypeSlider } from './TypeSlider'
import type { Typography } from './typography'

interface Props extends Omit<SliderActions, 'apply'> {
  style: Typography
  apply: (patch: Partial<Typography>) => void
  reset: () => void
}
export function Paragraph({ style, reset, ...actions }: Props) {
  return (
    <div className="paragraph">
      <div className="type-pair">
        <TypeSlider kind="paragraphGap" value={style.paragraphGap} {...actions} />
        <TypeSlider kind="vertical" value={style.vertical} {...actions} />
      </div>
      <div className="type-row">
        <span>{t('缩进', 'Indent')}</span>
        {(['original', 0, 1, 2] as const).map((indent) => (
          <button
            type="button"
            key={indent}
            aria-pressed={style.indent === indent}
            onClick={() => actions.apply({ indent })}
          >
            {indent === 'original'
              ? t('原书', 'Original')
              : indent
                ? t(`${indent} 字`, `${indent} em`)
                : t('无', 'None')}
          </button>
        ))}
      </div>
      <div className="type-row">
        <span>{t('对齐', 'Align')}</span>
        {(['original', 'start', 'justify'] as const).map((align, i) => (
          <button
            type="button"
            key={align}
            aria-pressed={style.align === align}
            onClick={() => actions.apply({ align })}
          >
            {[t('原书', 'Original'), t('左对齐', 'Left'), t('两端', 'Justify')][i]}
          </button>
        ))}
      </div>
      <button className="type-reset" type="button" onClick={reset}>
        {t('恢复默认排版', 'Reset layout')}
      </button>
    </div>
  )
}
