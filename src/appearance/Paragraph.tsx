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
        <span>缩进</span>
        {(['original', 0, 1, 2] as const).map((indent) => (
          <button
            type="button"
            key={indent}
            aria-pressed={style.indent === indent}
            onClick={() => actions.apply({ indent })}
          >
            {indent === 'original' ? '原书' : indent ? `${indent} 字` : '无'}
          </button>
        ))}
      </div>
      <div className="type-row">
        <span>对齐</span>
        {(['original', 'start', 'justify'] as const).map((align, i) => (
          <button
            type="button"
            key={align}
            aria-pressed={style.align === align}
            onClick={() => actions.apply({ align })}
          >
            {['原书', '左对齐', '两端'][i]}
          </button>
        ))}
      </div>
      <button className="type-reset" type="button" onClick={reset}>
        恢复默认排版
      </button>
    </div>
  )
}
