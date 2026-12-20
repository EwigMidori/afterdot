import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

const version: string = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version

function button(page: Page, name: string | RegExp) {
  return page.getByRole('button', { name, exact: typeof name === 'string' })
}

async function openSettings(page: Page) {
  await page.emulateMedia({ colorScheme: 'light' })
  await page.goto('/')
  await button(page, '跳过引导').click()
  await button(page, '设置').click()
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible()
}

async function browserBack(page: Page) {
  await expect.poll(() => page.evaluate(() => window.history.state?.afterdot)).toBe('back')
  await page.goBack()
}

test('设置按用途呈现操作和当前状态，学习水平、深色和语言变化后同步更新', async ({ page }) => {
  await openSettings(page)
  const options = page.getByRole('navigation', { name: '设置选项' })
  for (const title of ['阅读与学习', '数据与隐私', '帮助与关于'])
    await expect(options.getByRole('heading', { name: title })).toBeVisible()
  const languages = options.getByRole('button', { name: '语言', exact: true })
  const level = options.getByRole('button', { name: '学习水平', exact: true })
  const reading = options.getByRole('button', { name: '阅读设置', exact: true })
  await expect(languages).toContainText('简体中文')
  await expect(languages).toContainText('英语')
  await expect(languages).toHaveAccessibleDescription('简体中文 → 英语')
  await expect(languages.getByText('简体中文 → 英语')).toBeVisible()
  await expect(level).toContainText('四级')
  await expect(level).toHaveAccessibleDescription('四级')
  await expect(reading).toContainText('明亮')
  await expect(reading).toContainText('20')
  await expect(reading).toHaveAccessibleDescription('明亮 · 20')
  await expect(options.getByRole('button', { name: '备份与恢复' })).toBeVisible()
  await expect(options.getByRole('button', { name: /^(隐私说明|AI 与隐私)$/ })).toBeVisible()
  await expect(options.getByRole('button', { name: '阅读引导' })).toBeVisible()

  await level.click()
  await button(page, /^六级/).click()
  await button(page, '关闭').click()
  await expect(level).toContainText('六级')
  await reading.click()
  await button(page, '深色').click()
  await button(page, '关闭').click()
  await expect(reading).toContainText('深色')
  await expect(reading).toHaveAccessibleDescription('深色 · 20')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await languages.click()
  await button(page, 'English').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await button(page, 'Settings').click()
  const english = page.getByRole('navigation', { name: 'Settings options' })
  for (const title of ['Reading & learning', 'Data & privacy', 'Help & about'])
    await expect(english.getByRole('heading', { name: title })).toBeVisible()
  await expect(english.getByRole('button', { name: 'Languages' })).toContainText('English')
  await expect(english.getByRole('button', { name: 'Languages' })).toContainText('Japanese')
  await expect(english.getByRole('button', { name: 'Study level' })).toContainText('N3')
  await expect(english.getByRole('button', { name: 'Reading settings' })).toContainText('Dark')
  await page.reload()
  await button(page, 'Settings').click()
  await expect(english.getByRole('button', { name: 'Reading settings' })).toContainText('Dark')
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await english.getByRole('button', { name: 'About Afterdot' }).click()
  const about = page.getByRole('dialog', { name: 'About Afterdot' })
  await expect(about).toContainText(version)
  await expect(about.getByRole('button', { name: 'Reading help' })).toBeVisible()
  await expect(about.getByRole('button', { name: 'Open source & credits' })).toBeVisible()
  await about.getByRole('button', { name: 'Dictionary licenses' }).click()
  const licenses = page.getByRole('dialog', { name: 'Dictionary licenses' })
  await expect(licenses.getByRole('button', { name: 'Japanese–English' })).toBeVisible()
  await button(page, 'Back').click()
  await expect(about).toBeVisible()
  await button(page, 'Close').click()
  await english.getByRole('button', { name: 'Languages' }).click()
  await button(page, '简体中文').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await button(page, '设置').click()
  await expect(options.getByRole('button', { name: '语言' })).toContainText('日语')
  await expect(options.getByRole('button', { name: '学习水平' })).toContainText('N3')
  expect(await page.pageErrors()).toEqual([])
})

test('窄屏关于页能访问各项说明和词典许可，返回保持原层级', async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('Missing Playwright baseURL')
  const origin = new URL(baseURL).origin
  const external: string[] = []
  await page.context().route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(`${origin}/`) || /^(blob|data):/.test(url)) return route.continue()
    external.push(url)
    return route.abort()
  })
  await page.setViewportSize({ width: 320, height: 568 })
  await openSettings(page)
  const aboutEntry = button(page, '关于句末')
  await aboutEntry.scrollIntoViewIfNeeded()
  await expect(aboutEntry).toBeInViewport()
  await aboutEntry.click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('关于句末')
  await expect(dialog).toContainText(version)
  await expect(dialog).toContainText('Afterdot')
  await expect(dialog).toContainText('名称和标志的权利由原权利人保留')
  const fits = () => dialog.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)
  await expect.poll(fits).toBe(true)
  const entries = ['阅读帮助', '开源项目与鸣谢', '词典来源与许可']
  for (const name of entries) {
    const entry = dialog.getByRole('button', { name, exact: true })
    await entry.scrollIntoViewIfNeeded()
    await expect(entry).toBeInViewport()
    await expect(entry).toBeEnabled()
    const bounds = await entry.boundingBox()
    expect(bounds?.height).toBeGreaterThanOrEqual(44)
  }

  for (const name of entries.slice(0, -1)) {
    await dialog.getByRole('button', { name, exact: true }).click()
    await expect(dialog).toHaveAccessibleName(name)
    if (name === '阅读帮助') {
      await expect(dialog).toContainText('查词和读句子')
      await expect(dialog).toContainText('收藏与复习')
    } else {
      await expect(dialog).toContainText('MPL 2.0')
      await dialog.getByRole('button', { name: 'MPL 2.0', exact: true }).click()
      await expect(dialog).toHaveAccessibleName('MPL 2.0')
      await expect(dialog).toContainText('Mozilla Public License')
      await button(page, '返回').click()
      await expect(dialog).toHaveAccessibleName('开源项目与鸣谢')
    }
    await button(page, '返回').click()
    await expect(dialog).toHaveAccessibleName('关于句末')
  }
  await dialog.getByRole('button', { name: '词典来源与许可', exact: true }).click()
  await expect(dialog).toHaveAccessibleName('词典来源与许可')
  const dictionaries = [
    ['英汉词典', 'MIT License'],
    ['日汉词典', 'Chinese Wiktionary contributors'],
    ['日英词典', 'English Wiktionary contributors'],
  ] as const
  for (const [name, content] of dictionaries) {
    await dialog.getByRole('button', { name, exact: true }).click()
    await expect(dialog).toHaveAccessibleName(name)
    await expect(dialog).toContainText(content)
    await expect(dialog).toContainText(name === '英汉词典' ? 'Permission is hereby granted' : 'CC BY-SA 4.0')
    await expect.poll(fits).toBe(true)
    await button(page, '返回').click()
    await expect(dialog).toHaveAccessibleName('词典来源与许可')
  }
  await browserBack(page)
  await expect(dialog).toHaveAccessibleName('关于句末')
  await page.keyboard.press('Escape')
  await expect(dialog).toHaveCount(0)
  await expect(page.getByRole('heading', { name: '设置' })).toBeVisible()
  await button(page, /^(隐私说明|AI 与隐私)$/).click()
  await expect(dialog).toBeVisible()
  const handled = await page.evaluate(
    () => !window.dispatchEvent(new Event('afterdot:back', { cancelable: true })),
  )
  expect(handled).toBe(true)
  await expect(dialog).toHaveCount(0)
  await expect(button(page, '设置')).toHaveAttribute('aria-current', 'page')
  expect(external).toEqual([])
  expect(await page.pageErrors()).toEqual([])
})
