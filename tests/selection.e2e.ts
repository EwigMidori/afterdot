import { expect, type Frame, type Page, test } from '@playwright/test'

async function chapter(page: Page, title?: string) {
  await expect(page.locator('.book-surface')).toBeVisible()
  await expect.poll(() => page.frames().some((f) => f.url().startsWith('blob:'))).toBe(true)
  const frame = page.frames().find((f) => f.url().startsWith('blob:'))
  if (!frame) throw new Error('未找到章节正文')
  if (title) await expect(frame.locator('h2').first()).toHaveText(title)
  await frame.locator('p').first().waitFor()
  await frame.evaluate(async () => {
    await document.fonts.ready
  })
  return frame
}

async function select(frame: Frame, text: string, index = 0) {
  await frame
    .locator('p')
    .nth(index)
    .evaluate((p, term) => {
      const node = p.firstChild
      const at = node?.nodeValue?.indexOf(term) ?? -1
      if (!node || at < 0) throw new Error('选区起点无效')
      document.getSelection()?.setBaseAndExtent(node, at, node, at + term.length)
    }, text)
}

// Foliate uses a closed shadow root. Translate an actual glyph rectangle to
// page coordinates so the final gesture goes through the normal input path.
async function tap(page: Page, frame: Frame, text: string, touch: boolean, index = 0) {
  const box = await (await frame.frameElement()).boundingBox()
  if (!box) throw new Error('书页尚未显示')
  const point = await frame
    .locator('p')
    .nth(index)
    .evaluate((p, term) => {
      const node = p.firstChild
      const at = node?.nodeValue?.indexOf(term) ?? -1
      if (!node || at < 0) throw new Error('找不到目标词')
      const range = document.createRange()
      range.setStart(node, at)
      range.setEnd(node, at + term.length)
      const first = range.getClientRects()[0]
      return { x: first.x + first.width / 2, y: first.y + first.height / 2 }
    }, text)
  if (touch) await page.touchscreen.tap(box.x + point.x, box.y + point.y)
  else await page.mouse.click(box.x + point.x, box.y + point.y)
}

test.beforeEach(async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '跳过引导' }).click()
  await expect(page.getByRole('heading', { name: '书架' })).toBeVisible()
})
test.afterEach(async ({ page }) => {
  expect((await page.pageErrors()).map((error) => error.message)).toEqual([])
})

test('调整原生选区时只显示操作条，主动摘录后书页清除选区和配对底色', async ({ page }) => {
  await page.getByRole('heading', { name: 'The Great Gatsby' }).click()
  const frame = await chapter(page)
  const bar = page.getByRole('toolbar', { name: '选文操作' })
  const panel = page.getByRole('complementary', { name: '查询结果' })
  await select(frame, 'my younger')
  await expect(bar).toBeVisible()
  await expect(panel).toHaveCount(0)
  await select(frame, 'my younger and more vulnerable years')
  await expect(bar).toBeVisible()
  await expect(panel).toHaveCount(0)
  await expect
    .poll(() => frame.evaluate(() => document.getSelection()?.toString()))
    .toBe('my younger and more vulnerable years')
  await bar.getByRole('button', { name: '摘录' }).click()
  await expect(panel).toBeVisible()
  await expect(bar).toHaveCount(0)
  expect(await frame.evaluate(() => document.getSelection()?.isCollapsed)).toBe(true)
  expect(await frame.evaluate(() => CSS.highlights.has('slr-lookup'))).toBe(false)
})

test('跨章续选可向前向后延伸和取消，每个章节仅计入一次', async ({ page, hasTouch }) => {
  const bar = page.getByRole('toolbar', { name: '选文操作' })
  const next = bar.getByRole('button', { name: '下一页续选' })
  const prev = bar.getByRole('button', { name: '上一页续选' })
  const panel = page.getByRole('complementary', { name: '查询结果' })
  await page.getByRole('button', { name: '导入', exact: true }).click()
  await page.getByLabel('标题').fill('Connected chapters')
  await page
    .getByLabel('粘贴文本')
    .fill(
      'Chapter I\nWe read books together.\nChapter II\nA story starts here.\nChapter III\nNo story ends yet.',
    )
  await page.getByRole('button', { name: '导入并阅读' }).click()
  const first = await chapter(page, 'Chapter I')
  await select(first, 'read')
  await expect(prev).toBeDisabled()
  await next.click()
  await expect(bar).toContainText('点击选文终点')
  await expect.poll(() => first.isDetached()).toBe(true)
  const second = await chapter(page, 'Chapter II')
  await tap(page, second, 'starts', hasTouch)
  await expect(panel).toHaveCount(0)
  await bar.getByRole('button', { name: '查词' }).click()
  await expect(panel).toContainText('read books together. Chapter II A story starts')
  await page.getByRole('button', { name: '关闭查询' }).click()
  await select(second, 'story')
  await prev.click()
  await expect(bar).toContainText('点击选文起点')
  await expect.poll(() => second.isDetached()).toBe(true)
  const returned = await chapter(page, 'Chapter I')
  await tap(page, returned, 'books', hasTouch)
  await bar.getByRole('button', { name: '查词' }).click()
  await expect(panel).toContainText('books together. Chapter II A story')
  await page.getByRole('button', { name: '关闭查询' }).click()
  await select(returned, 'read')
  await next.click()
  await expect.poll(() => returned.isDetached()).toBe(true)
  await bar.getByRole('button', { name: '取消选文' }).click()
  await expect(bar).toHaveCount(0)
  const fresh = await chapter(page, 'Chapter II')
  await tap(page, fresh, 'story', hasTouch)
  await expect(panel).toContainText('story')
  await expect(panel).not.toContainText('read books')
})

test('分页重排前后沿用同一选区起点，中间段落按阅读顺序保留', async ({ page, hasTouch }) => {
  const bar = page.getByRole('toolbar', { name: '选文操作' })
  const paragraphs = Array.from({ length: 50 }, (_, i) => `Line ${i} ends here.`)
  await page.getByRole('button', { name: '导入', exact: true }).click()
  await page.getByLabel('标题').fill('Pages')
  await page.getByLabel('粘贴文本').fill(paragraphs.join('\n'))
  await page.getByRole('button', { name: '导入并阅读' }).click()
  const frame = await chapter(page)
  const first = await frame.locator('p').first().boundingBox()
  if (!first) throw new Error('书页区域不可见')
  const next = await frame.locator('p').evaluateAll((list) => {
    const x = list[0].getBoundingClientRect().x
    return list.findIndex((p) => Math.abs(x - p.getBoundingClientRect().x) > 2)
  })
  if (next < 2) throw new Error('测试文本缺少第二页')
  await select(frame, 'ends', next - 2)
  await bar.getByRole('button', { name: '下一页续选' }).click()
  await expect
    .poll(async () => {
      const box = await frame.locator('p').nth(next).boundingBox()
      return box ? Math.abs(box.x - first.x) : Infinity
    })
    .toBeLessThan(1.25)
  await tap(page, frame, 'Line', hasTouch, next)
  await bar.getByRole('button', { name: '查词' }).click()
  await expect(page.getByRole('complementary', { name: '查询结果' })).toContainText(
    `ends here. ${paragraphs[next - 1]} Line`,
  )
})

test('拖选和系统选区仅按用户下一次点击切换，点空白直接收起', async ({ page, hasTouch }) => {
  await page.getByRole('heading', { name: 'The Great Gatsby' }).click()
  const frame = await chapter(page)
  const bar = page.getByRole('toolbar', { name: '选文操作' })
  const panel = page.getByRole('complementary', { name: '查询结果' })
  if (hasTouch) await select(frame, 'younger')
  else {
    const box = await (await frame.frameElement()).boundingBox()
    if (!box) throw new Error('书页区域不可见')
    const rect = await frame
      .locator('p')
      .first()
      .evaluate((p) => {
        const node = p.firstChild
        const at = node?.nodeValue?.indexOf('younger') ?? -1
        if (!node || at < 0) throw new Error('无法定位要拖选的单词')
        const range = document.createRange()
        range.setStart(node, at)
        range.setEnd(node, at + 'younger'.length)
        const glyph = range.getBoundingClientRect()
        return { left: glyph.left, right: glyph.right, y: glyph.top + glyph.height / 2 }
      })
    await page.mouse.move(box.x + rect.left + 1, box.y + rect.y)
    await page.mouse.down()
    await page.mouse.move(box.x + rect.right - 1, box.y + rect.y, { steps: 8 })
    await expect(bar).toHaveCount(0)
    await expect(panel).toHaveCount(0)
    await page.mouse.up()
  }
  await expect(bar).toBeVisible()
  expect(await frame.evaluate(() => document.getSelection()?.toString())).toBe('younger')
  await tap(page, frame, 'vulnerable', hasTouch)
  await expect(panel).toContainText('容易受外界影响')
  await expect(bar).toHaveCount(0)
  await page.getByRole('button', { name: '关闭查询' }).click()
  await select(frame, 'younger')
  await expect(bar).toBeVisible()
  await tap(page, frame, ' ', hasTouch)
  await expect(bar).toHaveCount(0)
  await expect(panel).toHaveCount(0)
  await expect(page.getByRole('button', { name: '返回书架' })).toHaveCount(0)
})
