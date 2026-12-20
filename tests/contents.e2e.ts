import { expect, test } from '@playwright/test'
import { nestedBook } from './fixtures/nestedBook'

test('两千余章的四层目录可折叠、筛选、跳转并在再次打开时定位当前章', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const open = async () => {
    await button('显示阅读菜单').click()
    await button('目录与书签').click()
  }
  await page.goto('/')
  await button('跳过引导').click()
  await button('导入').click()
  await page.getByLabel('选择文件').setInputFiles({
    name: 'journeys.epub',
    mimeType: 'application/epub+zip',
    buffer: nestedBook(),
  })
  await expect(page.locator('.book-surface > *')).toBeVisible()
  await open()
  const active = page.locator('.chapters button[aria-current]')
  await expect(active).toHaveText('Chapter 1')
  await button('Volume 1').click()
  await expect(button('Volume 1')).toHaveAttribute('aria-expanded', 'false')
  await expect(button('Volume 2')).toBeInViewport()
  await expect(button('Part 1 · 1')).toHaveCount(0)
  const search = page.getByRole('searchbox', { name: '搜索目录' })
  await search.fill('Chapter 19 —')
  await expect(page.locator('.chapter-row')).toContainText('Volume 1 › Part 1 · 1')
  await search.fill('Notes 2220')
  await page.getByRole('button', { name: /Notes 2220/ }).click()
  await expect
    .poll(() =>
      page
        .frames()
        .find((f) => f.url().startsWith('blob:'))
        ?.title(),
    )
    .toBe('Chapter 2220')
  await open()
  await expect(active).toHaveText('Notes 2220')
  await expect(active).toBeInViewport({ ratio: 1 })
  await expect(button('Chapter 2220')).toBeInViewport()
  expect(await page.locator('.chapter-row').count()).toBeLessThan(48)
  await search.fill('Volume 2')
  await expect(page.locator('.chapter-row').first()).toContainText('Chapter 201')
  await button('清空目录搜索').click()
  await expect(search).toHaveValue('')
  await expect(active).toBeInViewport({ ratio: 1 })
  await page.locator('.chapters').evaluate((el) => {
    el.scrollTop = el.scrollHeight
  })
  await expect(button('Notes 2400')).toBeInViewport()
  expect(await page.pageErrors()).toEqual([])
})
