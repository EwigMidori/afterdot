import { z } from 'zod'
import type { Preferences } from '../library/data'

const style = z.object({
  face: z.enum(['serif', 'sans', 'original', 'literata', 'custom', 'noto']),
  fontSize: z.int().min(14).max(32),
  lineHeight: z.number().min(1.3).max(2.4),
  paragraphGap: z.number().min(0).max(1.6),
  side: z.int().min(8).max(44),
  vertical: z.int().min(8).max(48),
  width: z.int().min(480).max(880),
  indent: z.union([z.literal('original'), z.literal(0), z.literal(1), z.literal(2)]),
  align: z.enum(['original', 'start', 'justify']),
})
export type Typography = z.infer<typeof style>
export const typographySettings = z.object({
  en: style.optional(),
  ja: style.optional(),
  books: z.record(z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/), style),
})

export function defaultTypography(profile: Preferences['profile']): Typography {
  const japanese = profile === 'ja'
  return {
    fontSize: 20,
    face: 'serif',
    lineHeight: japanese ? 1.95 : 1.65,
    paragraphGap: japanese ? 0.4 : 0.6,
    side: 20,
    vertical: 16,
    width: japanese ? 640 : 680,
    indent: 'original',
    align: japanese ? 'original' : 'start',
  }
}

export function hasBookStyle(prefs: Preferences, bookId?: string) {
  return Boolean(bookId && prefs.typography && Object.hasOwn(prefs.typography.books, bookId))
}

export function typographyFor(prefs: Preferences, bookId?: string): Typography {
  const typography = prefs.typography
  if (bookId && typography && hasBookStyle(prefs, bookId)) return typography.books[bookId]
  return (
    typography?.[prefs.profile] ?? {
      ...defaultTypography(prefs.profile),
      fontSize: Math.round(prefs.fontSize),
    }
  )
}

export function scopePatch(prefs: Preferences, bookId: string, enabled: boolean) {
  const books = { ...prefs.typography?.books }
  if (enabled) books[bookId] = typographyFor(prefs)
  else delete books[bookId]
  return { typography: { ...prefs.typography, books } }
}

export function typographyPatch(prefs: Preferences, bookId: string | undefined, patch: Partial<Typography>) {
  const typography = prefs.typography ?? { books: {} }
  const next = { ...typographyFor(prefs, bookId), ...patch }
  if (bookId && hasBookStyle(prefs, bookId)) {
    return { typography: { ...typography, books: { ...typography.books, [bookId]: next } } }
  }
  return { typography: { ...typography, [prefs.profile]: next } }
}
