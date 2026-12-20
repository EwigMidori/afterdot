import { expect, test } from '@playwright/test'

test('在长章按百分比跳转后调整字号与边距，原句仍可见', async ({ page }) => {
  await page.goto('/')
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const slider = (name: string) => page.getByRole('slider', { name, exact: true })
  await button('跳过引导').click()
  await button('导入').click()
  // Short and wrapped paragraphs paginate at different rates. Restoring the
  // old percentage after a font change would land on an unrelated paragraph.
  const rows = Array.from({ length: 420 }, (_, n) =>
    n < 340 ? `Line ${n}.` : `Line ${n}. ${'The tide is returning. '.repeat(8)}`,
  )
  await page.getByLabel('选择文件').setInputFiles({
    name: 'reflow.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(rows.join('\n')),
  })
  await button('显示阅读菜单').click()
  await slider('阅读进度').fill('250')
  await expect.poll(async () => Number(await slider('阅读进度').inputValue())).toBeGreaterThan(200)
  await button('阅读设置').click()
  const chapter = page.frames().find((frame) => frame.url().startsWith('blob:'))
  if (!chapter) throw new Error('未打开章节')
  await chapter.evaluate(() => document.fonts.ready.then(() => undefined))
  const surface = await page.locator('.book-surface').boundingBox()
  if (!surface) throw new Error('缺少阅读区域')
  const visible = () =>
    chapter.locator('p').evaluateAll((paragraphs, bounds) => {
      const frame = window.frameElement?.getBoundingClientRect()
      if (!frame) throw new Error('阅读区域不可见')
      return paragraphs.flatMap((p, index) => {
        const rect = p.getClientRects()[0]
        if (!rect) return []
        const x = frame.left + rect.left
        return x >= bounds.x && x < bounds.x + bounds.width ? [index] : []
      })
    }, surface)
  const [anchor] = await visible()
  expect(anchor).toBeGreaterThan(20)
  for (const [key, size] of [
    ['End', 32],
    ['Home', 14],
  ] as const) {
    await slider('字号').press(key)
    await expect(chapter.locator('body')).toHaveCSS('font-size', `${size}px`)
    await expect.poll(visible).toContain(anchor)
  }
  const desktop = await slider('行宽').isVisible()
  const measure = desktop ? slider('行宽') : slider('边距')
  await measure.press(desktop ? 'Home' : 'End')
  await expect(measure).toHaveValue(desktop ? '480' : '44')
  const width = () =>
    chapter
      .locator('p')
      .first()
      .evaluate((p) => p.getBoundingClientRect().width)
  await expect.poll(width).toBeCloseTo(desktop ? 480 : surface.width - 88, 0)
  await expect.poll(visible).toContain(anchor)
  expect(await page.pageErrors()).toEqual([])
})
