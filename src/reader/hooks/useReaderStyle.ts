import { type CSSProperties, useMemo } from 'react'
import { useReadingFont } from '../../appearance/fonts/useReadingFont'
import { isDarkTheme, themes } from '../../appearance/themes'
import { typographyFor } from '../../appearance/typography'
import type { Preferences } from '../../library/data'

export function useReaderStyle(prefs: Preferences, bookId: string) {
  const { theme, flow, profile } = prefs
  const typography = useMemo(() => typographyFor(prefs, bookId), [prefs, bookId])
  const { fontFamily, fontCss } = useReadingFont(typography.face, profile)
  // Reserve once per opt-in. Neither late definitions nor tool visibility
  // change the line boxes, and the user's chosen spacing stays untouched.
  const furigana = profile === 'ja' && !prefs.pure ? prefs.furigana : 'off'
  const ruby = profile === 'ja' && (prefs.inlineGloss || furigana !== 'off')
  const minimum = 1 + (prefs.inlineGloss ? 13 / typography.fontSize : 0) + (ruby ? 0.55 : 0)
  const lineHeight = prefs.pure ? typography.lineHeight : Math.max(typography.lineHeight, minimum)
  // A page starts with just half the leading above the first line.
  const rubyInset =
    furigana !== 'off' ? Math.max(0, Math.ceil((1 - lineHeight / 2) * typography.fontSize + 2)) : 0
  const nightImages = isDarkTheme(theme) ? (prefs.nightImages ?? 'dim') : undefined
  const style = useMemo(
    () => ({
      ...themes[theme],
      ...typography,
      lineHeight,
      flow,
      fontFamily,
      fontCss,
      rubyInset,
      nightImages,
    }),
    [theme, flow, typography, lineHeight, fontFamily, fontCss, rubyInset, nightImages],
  )
  const edgeStyle: CSSProperties & { '--edge': string } = { '--edge': `${typography.vertical}px` }
  return { style, edgeStyle, furigana }
}
