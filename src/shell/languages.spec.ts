import { afterEach, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllGlobals()
  vi.resetModules()
})

it.each([
  ['{}', 'zh-Hans'],
  ['invalid JSON', 'zh-Hans'],
  [JSON.stringify({ profile: 'en', explanationLanguage: 'en' }), 'zh-Hans'],
  [JSON.stringify({ profile: 'ja', explanationLanguage: 'en' }), 'en'],
])('selects the interface language once on startup from %s', async (prefs, expected) => {
  const getItem = vi.fn().mockReturnValue(prefs)
  vi.stubGlobal('window', { localStorage: { getItem } })
  const { explanationLanguage, t } = await import('../language/pairs')
  getItem.mockReturnValue(null)
  expect(explanationLanguage()).toBe(expected)
  expect(t('书架', 'Bookshelf')).toBe(expected === 'en' ? 'Bookshelf' : '书架')
  expect(getItem).toHaveBeenCalledOnce()
})

it('limits selection to supported language pairs', async () => {
  const { supportsPair } = await import('../language/pairs')
  expect(supportsPair('zh-Hans', 'en')).toBe(true)
  expect(supportsPair('zh-Hans', 'ja')).toBe(true)
  expect(supportsPair('en', 'ja')).toBe(true)
  expect(supportsPair('en', 'en')).toBe(false)
})
