import { expect, type Page, test } from '@playwright/test'

async function swipe(page: Page, from: number, to: number, top = 390, bottom = top) {
  const session = await page.context().newCDPSession(page)
  const point = (t: number) => [{ x: from + (to - from) * t, y: top + (bottom - top) * t }]
  try {
    await session.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: point(0) })
    for (let step = 1; step <= 8; step++)
      await session.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: point(step / 8) })
    await session.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })
  } finally {
    await session.detach()
  }
}

async function androidBack(page: Page) {
  return page.evaluate(() => !window.dispatchEvent(new Event('afterdot:back', { cancelable: true })))
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '跳过引导' }).click()
  await expect(page.getByRole('heading', { name: '书架' })).toBeVisible()
})

test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.message)).toEqual([])
})

test('返回先收起搜索、移除确认及书籍详情，书架交还宿主', async ({ page }) => {
  const book = page.getByRole('heading', { name: 'The Great Gatsby' })
  const dialog = page.getByRole('dialog')
  await page.getByRole('button', { name: '搜索书架' }).click()
  await page.getByLabel('搜索书名或作者').fill('Gatsby')
  expect(await androidBack(page)).toBe(true)
  await expect(page.getByLabel('搜索书名或作者')).toHaveCount(0)
  await page.getByRole('button', { name: '管理 The Great Gatsby' }).click()
  await dialog.getByRole('button', { name: '移除书籍' }).click()
  expect(await androidBack(page)).toBe(true)
  await expect(dialog).toHaveAccessibleName('书籍详情')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(book).toBeVisible()
  expect(await androidBack(page)).toBe(false)
})

test('浏览器后退和快捷键逐层退出设置面板、词库、复习', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const title = (name: string) => page.getByRole('heading', { name, exact: true })
  const back = async () => {
    await expect.poll(() => page.evaluate(() => window.history.state?.afterdot)).toBe('back')
    await page.goBack()
  }
  await button('设置').click()
  await button('学习水平').click()
  await expect(page.getByRole('dialog')).toBeVisible()
  await button('导入熟词').click()
  await page.getByLabel('粘贴熟词').fill('weather')
  await back()
  await expect(button('导入熟词')).toBeVisible()
  await back()
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(title('设置')).toBeVisible()
  await back()
  await expect(title('书架')).toBeVisible()
  await button('复习').click()
  await button('词库').click()
  await expect(title('词库')).toBeVisible()
  await back()
  await expect(title('复习')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(title('书架')).toBeVisible()
})

test('阅读中的返回依次关闭目录、菜单，最后回书架', async ({ page }) => {
  await page.getByRole('heading', { name: 'The Great Gatsby' }).click()
  await expect(page.locator('.reader-error')).toHaveCount(0)
  await page.getByRole('button', { name: '显示阅读菜单' }).click()
  const contents = page.getByRole('button', { name: '目录与书签' })
  await contents.click()
  await expect(page.getByRole('dialog')).toBeVisible()
  expect(await androidBack(page)).toBe(true)
  await expect(contents).toBeVisible()
  expect(await androidBack(page)).toBe(true)
  await expect(contents).toHaveCount(0)
  await expect(page.locator('.book-surface')).toBeVisible()
  expect(await androidBack(page)).toBe(true)
  await expect(page.getByRole('heading', { name: '书架' })).toBeVisible()
})

test.describe('触控导航', () => {
  test.use({ hasTouch: true })
  test('拖动时相邻页面实时跟手，取消后回弹，松手后吸附', async ({ page }) => {
    const session = await page.context().newCDPSession(page)
    const panels = page.locator('.tab-page')
    const width = await panels.first().evaluate((element) => element.getBoundingClientRect().width)
    const positions = () =>
      panels.evaluateAll((elements) => elements.map((element) => element.getBoundingClientRect().left))
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd' | 'touchCancel', x?: number) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: x === undefined ? [] : [{ x, y: 390 }] })
    const expectPosition = async (left: number) => {
      await expect.poll(async () => Math.abs((await positions())[0] - left)).toBeLessThan(1)
      const [first, second, third] = await positions()
      expect(second - first).toBeCloseTo(width, 0)
      expect(third - second).toBeCloseTo(width, 0)
    }
    try {
      await touch('touchStart', 300)
      await touch('touchMove', 250)
      await expectPosition(-50)
      await touch('touchMove', 150)
      await expectPosition(-150)
      await expect(page.getByRole('button', { name: '书架', exact: true })).toHaveAttribute(
        'aria-current',
        'page',
      )
      await touch('touchMove', 220)
      await expectPosition(-80)
      await touch('touchCancel')
      await expectPosition(0)

      await touch('touchStart', 300)
      await touch('touchMove', 270)
      await expectPosition(-30)
      await touch('touchEnd')
      await expectPosition(0)

      await touch('touchStart', 300)
      await touch('touchMove', 100)
      await expectPosition(-200)
      await touch('touchEnd')
      await expectPosition(-width)
      await expect(page.getByRole('heading', { name: '复习', exact: true })).toBeVisible()

      await touch('touchStart', 100)
      await touch('touchMove', 250)
      await expectPosition(-width + 150)
      await touch('touchEnd')
      await expectPosition(0)
      await expect(page.getByRole('heading', { name: '书架', exact: true })).toBeVisible()
    } finally {
      await session.detach()
    }
  })

  test('左右滑动切换三页，二级页面和弹窗只接受左边缘返回', async ({ page }) => {
    const title = (name: string) => page.getByRole('heading', { name, exact: true })
    await swipe(page, 280, 170, 490, 190)
    await expect(title('书架')).toBeVisible()
    await swipe(page, 282, 65, 152)
    await expect(title('复习')).toBeVisible()
    await swipe(page, 337, 70)
    await expect(title('设置')).toBeVisible()
    await page.getByRole('button', { name: '阅读设置' }).click()
    await expect(page.getByRole('dialog')).toBeVisible()
    await swipe(page, 96, 305)
    await expect(page.getByRole('dialog')).toBeVisible()
    await swipe(page, 5, 240)
    await expect(page.getByRole('dialog')).toHaveCount(0)
    await expect(title('设置')).toBeVisible()
    await swipe(page, 82, 273)
    await expect(title('复习')).toBeVisible()
    await page.getByRole('button', { name: '词库' }).click()
    await expect(title('词库')).toBeVisible()
    await swipe(page, 90, 263)
    await expect(title('词库')).toBeVisible()
    await swipe(page, 6, 220)
    await expect(title('复习')).toBeVisible()
    await swipe(page, 108, 312)
    await expect(title('书架')).toBeVisible()
    await title('The Great Gatsby').click()
    await expect(page.locator('.book-surface')).toBeVisible()
    await expect(page.locator('.reader-error')).toHaveCount(0)
    await swipe(page, 4, 245)
    await expect(title('书架')).toBeVisible()
  })

  test('长页可以独立纵向滚动，切换回来时恢复页首', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 300 })
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    const scrollTop = () => page.locator('.tab-page:not([inert])').evaluate((panel) => panel.scrollTop)
    await button('设置').click()
    await swipe(page, 200, 200, 190, 50)
    await expect.poll(scrollTop).toBeGreaterThan(0)
    await expect(button('设置')).toHaveAttribute('aria-current', 'page')
    await button('复习').click()
    await expect.poll(scrollTop).toBe(0)
    await button('设置').click()
    await expect.poll(scrollTop).toBe(0)
  })
})
