import { expect, test } from '@playwright/test'

test('首次引导能完成、跳过与重看，离开后恢复正常阅读', async ({ page, hasTouch }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const tour = page.locator('.reading-guide')
  await page.goto('/')
  if (hasTouch) await page.getByRole('button', { name: /日语/ }).click()
  await button('开始阅读').click()
  await expect(tour).toContainText('轻点查词')
  for (const title of ['双击查看整句', hasTouch ? '长按选一段' : '拖动选择文字', '翻到下一页', '轻点空白']) {
    await button('下一步').click()
    await expect(tour).toContainText(title)
  }
  await button('完成').click()
  await expect(tour).toHaveCount(0)
  const title = hasTouch ? '坊っちゃん' : 'Alice’s Adventures in Wonderland'
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  await button('设置').click()
  await button('阅读引导').click()
  await expect(tour).toBeVisible()
  await button('跳过引导').click()
  await expect(tour).toHaveCount(0)
  await expect(page.locator('.driver-overlay')).toHaveCount(0)
  await button('书架').click()
  await page.getByRole('heading', { name: title }).click()
  await page.waitForSelector('.book-surface > *')
  await button('显示阅读菜单').click()
  await button('返回书架').click()
  await page.reload()
  await expect(page.getByRole('heading', { name: '书架' })).toBeVisible()
  await expect(tour).toHaveCount(0)
  expect(await page.pageErrors()).toEqual([])
})
