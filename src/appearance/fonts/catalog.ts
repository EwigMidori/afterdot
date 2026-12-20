import serifItalic from '@fontsource/source-serif-4/files/source-serif-4-latin-400-italic.woff2?url'
import serifRegular from '@fontsource/source-serif-4/files/source-serif-4-latin-400-normal.woff2?url'
import type { Language } from '../../language/courses'
import type { Typography } from '../typography'

export type ReadingFace = Typography['face']
export type StoredFace = Extract<ReadingFace, 'noto' | 'custom'>
export const japaneseSerif = '"Yu Mincho", "Hiragino Mincho ProN", "Noto Serif CJK JP", serif'
export const japaneseSans = '"Yu Gothic", "Hiragino Sans", "Noto Sans CJK JP", sans-serif'

const embedded = {
  serif: {
    name: 'Source Serif 4',
    regular: serifRegular,
    italic: serifItalic,
  },
  literata: {
    name: 'Literata',
    regular: './fonts/literata-latin-400-normal.woff2',
    italic: './fonts/literata-latin-400-italic.woff2',
  },
}

interface ReaderFont {
  fontFamily: string
  fontCss: string
}

export function readingFont(
  face: ReadingFace,
  profile: Language,
  baseURI: string,
  installedUrl?: string,
): ReaderFont {
  const fallback = profile === 'ja' ? japaneseSerif : 'Georgia, serif'
  if (face === 'original') return { fontFamily: '', fontCss: '' }
  if (face === 'sans')
    return { fontFamily: profile === 'ja' ? japaneseSans : 'system-ui, sans-serif', fontCss: '' }
  if (face === 'noto' || face === 'custom') {
    if (installedUrl) {
      const name = face === 'noto' ? 'Afterdot Noto Serif JP' : 'Afterdot Custom'
      return {
        fontFamily: `"${name}", ${fallback}`,
        fontCss: `@font-face{font-family:"${name}";src:url("${installedUrl}");font-display:swap}`,
      }
    }
    return readingFont('serif', profile, baseURI)
  }
  if (profile === 'ja' && face === 'serif') return { fontFamily: fallback, fontCss: '' }
  const font = embedded[face]
  const fontCss = (
    [
      ['normal', font.regular],
      ['italic', font.italic],
    ] as const
  )
    .map(
      ([style, url]) =>
        `@font-face{font-family:"${font.name}";src:url("${new URL(url, baseURI).href}") format("woff2");font-style:${style};font-weight:400;font-display:swap}`,
    )
    .join('\n')
  return { fontFamily: `"${font.name}", ${fallback}`, fontCss }
}
