import { expect, test } from '@playwright/test'

test('长书开读、翻页和摘录只访问本地资源', async ({ page }) => {
  const external: string[] = []
  await page.route(/^https?:/, async (route) => {
    const url = route.request().url()
    if (new URL(url).hostname === '127.0.0.1') return route.continue()
    external.push(url)
    return route.abort()
  })
  await page.addInitScript(() => {
    if (window !== window.top) return
    const text = Array.from({ length: 12000 }, (_, i) => `She set aside the papers for day ${i + 1}.`)
    const bytes = new TextEncoder().encode(text.join('\n\n'))
    const book = {
      id: 'long',
      profile: 'en',
      format: 'txt',
      title: 'Long book',
      author: '',
      progress: 0,
      cfi: '',
      bookmarks: [],
    }
    const asset = { token: crypto.randomUUID(), bytes: bytes.length }
    const invoke = async (command: string) => {
      if (command === 'shared_list') return []
      if (command === 'library_load')
        return { books: [book], words: [], revision: 1, assets: { long: asset } }
      if (command === 'library_file') return bytes.buffer
      if (command === 'library_write') return null
      throw new Error(command)
    }
    Object.assign(window, { isTauri: true, __TAURI_INTERNALS__: { invoke } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '跳过引导' }).click()
  await page.getByRole('heading', { name: 'Long book' }).click()
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await button('显示阅读菜单').click()
  await button('下一页').click()
  await expect(button('上一页')).toBeEnabled()
  await button('上一页').click()
  await expect(button('上一页')).toBeDisabled()
  await page.keyboard.press('Escape')
  await expect(button('下一页')).toBeHidden()
  const frame = page.frames().find((item) => item.url().startsWith('blob:'))
  if (!frame) throw new Error('正文尚未打开')
  const box = await (await frame.frameElement()).boundingBox()
  if (!box) throw new Error('正文不可见')
  const point = await frame
    .locator('p')
    .first()
    .evaluate((p) => {
      const node = p.firstChild
      if (!node) throw new Error('首段为空')
      const range = document.createRange()
      range.setStart(node, 4)
      range.setEnd(node, 7)
      const glyph = range.getBoundingClientRect()
      return { x: glyph.left + glyph.width / 2, y: glyph.top + glyph.height / 2 }
    })
  for (let attempt = 0; attempt < 2; attempt++) {
    await page.mouse.dblclick(box.x + point.x, box.y + point.y)
    const phrase = 'She set aside the papers for day 1.'
    await expect(page.locator('.bilingual')).toContainText(phrase)
    await expect(button('语法解析')).toHaveCount(0)
    if (attempt === 0) await button(`收藏 ${phrase}`).click()
    await expect(button(`已收藏 ${phrase}`)).toBeDisabled()
    await button('关闭查询').click()
    await expect(page.locator('.annotation')).toHaveCount(0)
  }
  await button('显示阅读菜单').click()
  await button('阅读设置').click()
  await button('阅读方式').click()
  await button('连续滚动').click()
  await button('关闭').click()
  await button('继续阅读').click()
  const chapter = await frame.frameElement()
  await page.mouse.move(box.x + 100, box.y + 200)
  await page.mouse.wheel(0, 900)
  await expect.poll(async () => (await chapter.boundingBox())?.y).toBeLessThan(-500)
  await button('显示阅读菜单').click()
  await button('目录与书签').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(external).toEqual([])
  expect(await page.pageErrors()).toEqual([])
})
