import { fileURLToPath } from 'node:url'
import { expect, type Page, test } from '@playwright/test'

async function tools(page: Page) {
  await page.getByRole('button', { name: '显示阅读菜单' }).click()
  await expect(page.getByRole('button', { name: '目录与书签' })).toBeVisible()
}

async function currentSection(page: Page) {
  await expect(page.locator('.book-surface > *')).toBeVisible()
  await expect(page.locator('.reader-error')).toHaveCount(0)
  await expect.poll(() => page.frames().some((frame) => frame.url().startsWith('blob:'))).toBe(true)
  const frame = page.frames().find((frame) => frame.url().startsWith('blob:'))
  if (!frame) throw new Error('书籍正文尚未显示')
  await frame.evaluate(() => document.fonts.ready.then(() => undefined))
  return frame
}

// Foliate hosts chapters in a sandboxed iframe inside a closed shadow root.
// Measure the rendered word, then send real pointer input in viewport coordinates.
async function wordCenter(page: Page, word: string) {
  const frame = await currentSection(page)
  const box = await (await frame.frameElement()).boundingBox()
  if (!box) throw new Error('阅读区域不可见')
  const glyph = await frame
    .locator('p')
    .first()
    .evaluate((paragraph, query) => {
      const node = paragraph.firstChild
      const offset = node?.nodeValue?.indexOf(query) ?? -1
      if (!node || offset < 0) throw new Error(`在首段中找不到 ${query}`)
      const range = document.createRange()
      range.setStart(node, offset)
      range.setEnd(node, offset + query.length)
      const first = range.getClientRects()[0]
      return {
        x: first.left + first.width / 2,
        y: first.top + first.height / 2,
      }
    }, word)
  return { x: box.x + glyph.x, y: box.y + glyph.y }
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '跳过引导' }).click()
  await expect(page.getByRole('heading', { name: '书架' })).toBeVisible()
})

test.afterEach(async ({ page }) => {
  const errors = await page.pageErrors()
  expect(errors.map((error) => error.message)).toEqual([])
})

test('回到书架前释放章节正文的尺寸监听', async ({ page }) => {
  await page.evaluate(() => {
    const bodies = new Set<Element>()
    const sync = () => {
      document.documentElement.dataset.watched = String(bodies.size)
    }
    window.ResizeObserver = class extends ResizeObserver {
      override observe(element: Element, options?: ResizeObserverOptions) {
        if (element.localName === 'body' && element.ownerDocument !== document) bodies.add(element)
        sync()
        super.observe(element, options)
      }
      override unobserve(element: Element) {
        bodies.delete(element)
        sync()
        super.unobserve(element)
      }
    }
  })
  await page.getByRole('heading', { name: 'The Great Gatsby' }).click()
  await currentSection(page)
  await expect(page.locator('html')).toHaveAttribute('data-watched', '1')
  await tools(page)
  await page.getByRole('button', { name: '返回书架' }).click()
  await expect(page.getByRole('heading', { name: '书架' })).toBeVisible()
  await expect(page.locator('html')).toHaveAttribute('data-watched', '0')
})

test('单击查词、双击和句末标点句译，重复查询保留已收藏状态', async ({ page, hasTouch }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.getByRole('heading', { name: 'The Great Gatsby' }).click()
  const tap = async (value: string, twice = false) => {
    const { x, y } = await wordCenter(page, value)
    if (hasTouch) {
      await page.touchscreen.tap(x, y)
      if (twice) await page.touchscreen.tap(x, y)
    } else await page.mouse.click(x, y, { clickCount: twice ? 2 : 1 })
  }
  const original = await wordCenter(page, 'vulnerable')
  await tap('vulnerable')
  const panel = page.getByRole('complementary', { name: '查询结果' })
  await expect(panel).toContainText('容易受外界影响')
  expect(await wordCenter(page, 'vulnerable')).toEqual(original)
  await button('收藏 vulnerable').click()
  await expect(button('已收藏 vulnerable')).toBeDisabled()
  await button('关闭查询').click()
  await tap('vulnerable', true)
  await expect(panel).toContainText('父亲那时给过我一句忠告')
  await expect(panel.locator('blockquote')).toContainText('vulnerable')
  await expect(panel.locator('.expression-chip')).toHaveCount(3)
  expect(await wordCenter(page, 'vulnerable')).toEqual(original)
  await expect(button('已收藏 vulnerable')).toBeDisabled()
  await button('关闭查询').click()
  await tap('.')
  await expect(panel).toContainText('父亲那时给过我一句忠告')
})

test('翻页后重新载入，恢复原进度和书签', async ({ page }) => {
  await page.getByRole('heading', { name: 'The Great Gatsby' }).click()
  await currentSection(page)
  await tools(page)
  const progress = page.locator('.tools-position small')
  const before = await progress.textContent()
  await page.getByRole('button', { name: '下一页' }).click()
  await expect(progress).not.toHaveText(before ?? '')
  const next = await progress.innerText()
  await page.getByRole('button', { name: '添加书签' }).click()
  await expect(page.getByRole('button', { name: '移除书签' })).toBeEnabled()
  await page.reload()
  await currentSection(page)
  await tools(page)
  await expect(progress).toHaveText(next)
  await expect(page.getByRole('button', { name: '移除书签' })).toBeEnabled()
})

test('导入本地 TXT，重启后保留书籍和原文', async ({ page }) => {
  await page.getByRole('button', { name: '导入', exact: true }).click()
  const content = 'A good beginning.\n\n今日は東京に行く。'
  await page.getByLabel('选择文件').setInputFiles({
    name: 'opening.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(content),
  })
  const frame = await currentSection(page)
  await expect(frame.locator('body')).toContainText('今日は東京に行く。')
  await page.reload()
  const restored = await currentSection(page)
  await expect(restored.locator('body')).toContainText('A good beginning.')
})

test('长目录重新展开后，当前章仍在视口中', async ({ page }) => {
  const content = Array.from({ length: 60 }, (_, i) => `Chapter ${i + 1}\n\nThe road goes on.`).join('\n\n')
  await page.getByRole('button', { name: '导入', exact: true }).click()
  await page.getByLabel('选择文件').setInputFiles({
    name: 'journey.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(content),
  })
  await currentSection(page)
  const open = async () => {
    await tools(page)
    await page.getByRole('button', { name: '目录与书签' }).click()
  }
  await open()
  await page.getByRole('button', { name: 'Chapter 45', exact: true }).click()
  await expect
    .poll(async () => (await currentSection(page)).locator('h2').first().textContent())
    .toBe('Chapter 45')
  await open()
  const current = page.locator('.chapters button[aria-current]')
  await expect(current).toHaveText('Chapter 45')
  await expect(current).toBeInViewport({ ratio: 1 })
})

test('导入含注音的 EPUB，保留排版并移除章节脚本及外链', async ({ page }) => {
  await page.getByRole('button', { name: '导入', exact: true }).click()
  const file = fileURLToPath(new URL('./fixtures/reading.epub', import.meta.url))
  await page.getByLabel('选择文件').setInputFiles(file)
  const frame = await currentSection(page)
  await expect(frame.locator('i')).toHaveText('Reader')
  await expect(frame.locator('rt')).toHaveText('とう')
  await expect(frame.locator('script, a[href]')).toHaveCount(0)
  await tools(page)
  await page.getByRole('button', { name: '目录与书签' }).click()
  await expect(page.getByRole('button', { name: 'Beginning' })).toBeVisible()
})

test('粘贴文本，补全词义，评分后保留进度并隔离语言档案', async ({ page }) => {
  const button = (name: string | RegExp) => page.getByRole('button', { name })
  const toReview = async () => {
    await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: /^复习/ }).click()
  }
  await button(/^导入$/).click()
  await page.getByLabel('标题').fill('Geology')
  await page.getByLabel('粘贴文本').fill('Quorvilium is abundant in this rock.')
  await button('导入并阅读').click()
  const point = await wordCenter(page, 'Quorvilium')
  await page.mouse.click(point.x, point.y)
  await button(/^收藏 Quorvilium$/).click()
  await button('关闭查询').click()
  await tools(page)
  await button('返回书架').click()
  await toReview()
  await expect(page.getByText('暂无待复习的词条')).toBeVisible()
  await button('词库').click()
  await button(/^Quorvilium/).click()
  await page.getByRole('textbox', { name: '释义' }).fill('虚构矿石')
  await button('保存并加入复习').click()
  await toReview()
  await expect(page.getByText('虚构矿石')).toHaveCount(0)
  await button('显示释义').click()
  await expect(page.getByText('虚构矿石')).toBeVisible()
  await button(/^良好/).click()
  await expect(page.getByText('本轮复习完成')).toBeVisible()
  await page.reload()
  await toReview()
  await expect(page.getByText('本轮复习完成')).toBeVisible()
  await page.getByRole('navigation', { name: '主导航' }).getByRole('button', { name: '书架' }).click()
  await button('切换语言').click()
  await button(/日语/).click()
  await expect(page.getByRole('heading', { name: '九時の海' })).toBeVisible()
  await toReview()
  await expect(page.getByText('暂无待复习的词条')).toBeVisible()
})

test('切换字号、深色、滚动模式后正文与偏好持续一致', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.getByRole('heading', { name: 'The Great Gatsby' }).click()
  const frame = await currentSection(page)
  const body = frame.locator('body')
  const size = await body.evaluate((element) => parseFloat(getComputedStyle(element).fontSize))
  await tools(page)
  await button('阅读设置').click()
  await page.getByRole('dialog').getByRole('button', { name: '增大字号' }).click()
  await button('深色').click()
  await button('阅读方式').click()
  await button('连续滚动').click()
  await button('关闭').click()
  await expect(body).toHaveCSS('font-size', `${size + 1}px`)
  await expect(page.locator('.book-surface > [flow]')).toHaveAttribute('flow', 'scrolled')
  await page.reload()
  const restored = await currentSection(page)
  await expect(restored.locator('body')).toHaveCSS('font-size', `${size + 1}px`)
  await expect(page.locator('.book-surface > [flow]')).toHaveAttribute('flow', 'scrolled')
  await tools(page)
  await button('阅读设置').click()
  await expect(button('深色')).toHaveAttribute('aria-pressed', 'true')
})

test('滚动模式仅保留安全区与窄页边，首行可查词，菜单开关保持滚动位置', async ({
  page,
  hasTouch,
  browserName,
}) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const insets = { top: 0, bottom: 0 }
  if (hasTouch && browserName === 'chromium') {
    insets.top = 49
    insets.bottom = 26
    const session = await page.context().newCDPSession(page)
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets })
  }
  await page.getByRole('heading', { name: 'Pride and Prejudice' }).click()
  const frame = await currentSection(page)
  await tools(page)
  await button('阅读设置').click()
  await button('阅读方式').click()
  await button('连续滚动').click()
  await button('关闭').click()
  await button('继续阅读').click()

  const bounds = await page.locator('.book-surface').evaluate((element) => {
    const { top, bottom } = element.getBoundingClientRect()
    return { top, bottom: window.innerHeight - bottom }
  })
  for (const side of ['top', 'bottom'] as const) {
    expect(bounds[side]).toBeGreaterThanOrEqual(insets[side])
    expect(bounds[side] - insets[side]).toBeLessThanOrEqual(16)
  }
  const point = await wordCenter(page, 'universally')
  if (hasTouch) await page.touchscreen.tap(point.x, point.y)
  else await page.mouse.click(point.x, point.y)
  await expect(page.getByRole('complementary', { name: '查询结果' })).toContainText('universally')
  await button('关闭查询').click()
  const chapter = await frame.frameElement()
  const offset = async () => (await chapter.boundingBox())?.y
  await page.mouse.move(point.x, point.y + 80)
  await page.mouse.wheel(0, 400)
  await expect.poll(offset).toBeLessThan(-250)
  const y = await offset()
  await tools(page)
  expect(await offset()).toBe(y)
  await button('继续阅读').click()
  expect(await offset()).toBe(y)
})

test('长难句点击语法后先展示全句，再分层解释相邻的 for 和 as', async ({ page, hasTouch }) => {
  const text =
    'You and the girls may go—or you may send them by themselves, which perhaps will be still better; for as you are as handsome as any of them, Mr. Bingley might like you the best of the party.”'
  await page.getByRole('button', { name: '导入', exact: true }).click()
  await page.getByLabel('选择文件').setInputFiles({
    name: 'pride.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(text),
  })
  const { x, y } = await wordCenter(page, 'themselves')
  if (hasTouch) {
    await page.touchscreen.tap(x, y)
    await page.touchscreen.tap(x, y)
  } else await page.mouse.dblclick(x, y)
  const toggle = page.getByRole('button', { name: '语法解析' })
  const steps = page.locator('.grammar-guide li')
  await expect(toggle).toHaveAttribute('aria-expanded', 'false')
  await expect(steps).toHaveCount(0)
  await toggle.click()
  await expect(steps.first()).toContainText('先按分号断开')
  await expect(steps.first()).toBeInViewport({ ratio: 1 })
  await expect(steps.locator('strong', { hasText: 'as you are' })).toHaveCount(1)
  await expect(steps.filter({ hasText: 'as handsome as any of them' })).toHaveAttribute('data-depth', '2')
  await expect(steps.last()).toContainText('开了个玩笑')
  await toggle.click()
  await expect(steps).toHaveCount(0)
})
