import { t } from '../language/pairs'
export const themes = {
  light: { background: '#faf9f6', foreground: '#22221f', name: t('明亮', 'Light') },
  paper: { background: '#f4e9d3', foreground: '#423729', name: t('纸张', 'Paper') },
  sage: { background: '#e1ecdf', foreground: '#25352b', name: t('豆绿', 'Sage') },
  mist: { background: '#e4e9ee', foreground: '#242e38', name: t('雾蓝', 'Mist') },
  dark: { background: '#191918', foreground: '#deded9', name: t('深色', 'Dark') },
  oled: { background: '#000000', foreground: '#cfcfca', name: t('纯黑', 'Black') },
} as const

export type ThemeKey = keyof typeof themes

export function isDarkTheme(theme: ThemeKey) {
  return theme === 'dark' || theme === 'oled'
}
