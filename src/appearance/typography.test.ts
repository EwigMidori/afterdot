import { expect, it } from 'vitest'
import { settings } from '../library/data'
import {
  defaultTypography,
  matchesSoothingTypography,
  pickSoothingFields,
  scopePatch,
  soothingTypography,
  typographyFor,
  typographyPatch,
} from './typography'

it('沿用已有字号，按档案保存排版，书籍可独立调整并恢复跟随档案', () => {
  const old = settings.parse({ fontSize: 18 })
  const en = settings.parse({ ...old, ...typographyPatch(old, 'first', { fontSize: 21, face: 'literata' }) })
  const separate = settings.parse({ ...en, ...scopePatch(en, 'first', true) })
  const tuned = settings.parse({
    ...separate,
    ...typographyPatch(separate, 'first', { side: 42, fontSize: 16 }),
  })
  expect(typographyFor(tuned, 'first')).toMatchObject({ fontSize: 16, side: 42, face: 'literata' })
  expect(typographyFor(tuned, 'second')).toMatchObject({ fontSize: 21, side: 20 })
  expect(typographyFor({ ...tuned, profile: 'ja' })).toMatchObject({
    fontSize: 18,
    lineHeight: 1.95,
    face: 'serif',
  })
  const restored = settings.parse({ ...tuned, ...scopePatch(tuned, 'first', false) })
  expect(typographyFor(restored, 'first')).toEqual(typographyFor(en))
})
it('拒绝越界的排版参数和未知字体，启动时沿用可读字号', () => {
  const prefs = settings.parse({ fontSize: 23 })
  for (const patch of [{ face: 'arbitrary' }, { lineHeight: 0 }, { side: 400 }, { indent: 8 }]) {
    const config = { books: {}, en: { ...typographyFor(prefs), ...patch } }
    expect(settings.shape.typography.removeCatch().safeParse(config).success).toBe(false)
    expect(typographyFor(settings.parse({ ...prefs, typography: config }))).toEqual(typographyFor(prefs))
  }
})

it('舒缓专注排版作为派生快照应用、微调退出并可恢复原字段', () => {
  const base = settings.parse({ profile: 'en', fontSize: 22 })
  const original = typographyFor(base)
  expect(matchesSoothingTypography(original, 'en')).toBe(false)
  expect(matchesSoothingTypography(defaultTypography('ja'), 'ja')).toBe(false)

  const snapshot = pickSoothingFields(original)
  const applied = settings.parse({
    ...base,
    ...typographyPatch(base, undefined, soothingTypography('en')),
  })
  const soothing = typographyFor(applied)
  expect(matchesSoothingTypography(soothing, 'en')).toBe(true)
  expect(soothing.fontSize).toBe(22)

  const tweaked = settings.parse({
    ...applied,
    ...typographyPatch(applied, undefined, { lineHeight: 1.75 }),
  })
  expect(matchesSoothingTypography(typographyFor(tweaked), 'en')).toBe(false)

  const restored = settings.parse({
    ...applied,
    ...typographyPatch(applied, undefined, snapshot),
  })
  expect(typographyFor(restored)).toEqual(original)
})
