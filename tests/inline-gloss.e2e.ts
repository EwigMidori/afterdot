import { expect, test } from '@playwright/test'

test('行间释义手动开启后仅查询可见难词，关闭后停止并恢复原行距', async ({ page }) => {
  await page.addInitScript(() => {
    if (window !== window.top) return
    const style = {
      fontSize: 14,
      lineHeight: 1.3,
      face: 'serif',
      side: 20,
      vertical: 16,
      width: 680,
      paragraphGap: 0.6,
      indent: 'original',
      align: 'original',
    }
    localStorage.setItem(
      'prefs',
      JSON.stringify({ study: { en: { level: 1 } }, typography: { en: style, books: {} } }),
    )
    const bytes = new TextEncoder().encode(
      Array.from({ length: 300 }, (_, i) => `An astronomer sings, number ${i}.`).join('\n\n'),
    )
    const book = {
      id: 'gloss',
      profile: 'en',
      format: 'txt',
      title: 'Gloss book',
      author: '',
      progress: 0,
      cfi: '',
      bookmarks: [],
    }
    const asset = { token: crypto.randomUUID(), bytes: bytes.length }
    const invoke = async (name: string) => {
      if (name === 'shared_list') return []
      if (name === 'library_load') return { books: [book], words: [], revision: 1, assets: { gloss: asset } }
      if (name === 'library_file') return bytes.buffer
      if (name === 'library_write') return null
      throw new Error(name)
    }
    Object.assign(window, { isTauri: true, __TAURI_INTERNALS__: { invoke } })
  })
  await page.goto('/')
  await page.getByRole('heading', { name: 'Gloss book' }).click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await expect.poll(() => page.frames().some((f) => f.url().startsWith('blob:'))).toBe(true)
  const frame = page.frames().find((f) => f.url().startsWith('blob:'))
  if (!frame) throw new Error('未打开章节')
  const text = frame.locator('p').first()
  await expect(text).toBeVisible()
  const line = () => text.evaluate((p) => getComputedStyle(p).lineHeight)
  const original = await line()
  const count = () =>
    frame.evaluate(
      () => window.frameElement?.parentElement?.querySelectorAll('[data-inline-gloss] span').length,
    )
  const toggle = async () => {
    await button('显示阅读菜单').click()
    await button('阅读设置').click()
    await button('阅读方式').click()
    await page.getByRole('switch', { name: '行间释义' }).click()
    await button('关闭').click()
    await button('继续阅读').click()
  }
  await toggle()
  await expect.poll(line).not.toBe(original)
  const bounds = await text.boundingBox()
  await expect.poll(count).toBeGreaterThanOrEqual(3)
  const labels = await frame.evaluate(
    () => window.frameElement?.parentElement?.querySelector('[data-inline-gloss]')?.textContent,
  )
  expect(labels).toContain('天文学家')
  expect(await text.boundingBox()).toEqual(bounds)
  await toggle()
  await expect.poll(line).toBe(original)
  await expect.poll(count).toBe(0)
  expect(await page.pageErrors()).toEqual([])
})
