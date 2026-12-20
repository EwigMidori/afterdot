import { expect, test } from '@playwright/test'

test('首次跟随系统明暗，选择纸色后关于页和重启沿用应用偏好', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const brand = page.locator('.brand img')
  const theme = async (dark: boolean) => {
    await expect(brand).toHaveAttribute('src', dark ? /app-logo-rounded-dark/ : /app-logo-rounded-light/)
    await expect
      .poll(() =>
        brand.evaluate((element) => element instanceof HTMLImageElement && element.naturalWidth > 0),
      )
      .toBe(true)
  }
  await page.emulateMedia({ colorScheme: 'dark' })
  await page.goto('/')
  await theme(true)
  await page.emulateMedia({ colorScheme: 'light' })
  await theme(false)
  await expect
    .poll(() =>
      page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--primary').trim()),
    )
    .toBe('#c9594a')
  await page.emulateMedia({ colorScheme: 'dark' })
  await theme(true)
  await button('跳过引导').click()
  await button('设置').click()
  await button('关于句末').click()
  await theme(true)
  await button('关闭').click()
  await button('阅读设置').click()
  await button('豆绿').click()
  await button('关闭').click()
  await page.reload()
  await button('设置').click()
  await button('关于句末').click()
  await theme(false)
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'sage')
})
