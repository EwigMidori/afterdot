import { readFileSync } from 'node:fs'
import { expect, test } from '@playwright/test'

const version: string = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version

test('公开离线版设置只呈现本地功能、隐私及项目版权信息', async ({ page, baseURL }) => {
  if (!baseURL) throw new Error('Missing Playwright baseURL')
  const origin = new URL(baseURL).origin
  const external: string[] = []
  await page.context().route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(`${origin}/`) || /^(blob|data):/.test(url)) return route.continue()
    external.push(url)
    return route.abort()
  })
  await page.goto('/')
  await page.getByRole('button', { name: '跳过引导' }).click()
  await page.getByRole('button', { name: '设置', exact: true }).click()
  const options = page.getByRole('navigation', { name: '设置选项' })
  await expect(options.getByRole('button', { name: '备份与恢复' })).toBeVisible()
  await expect(
    options.getByRole('button', { name: /账户|账号|登录|注册|订阅|云备份|AI 与隐私|Plus/i }),
  ).toHaveCount(0)
  await options.getByRole('button', { name: '隐私说明' }).click()
  const dialog = page.getByRole('dialog')
  await expect(dialog).toHaveAccessibleName('隐私说明')
  await expect(dialog).toContainText('保存在本机')
  await expect(dialog).toContainText('备份文件')
  await expect(dialog).toContainText('无线传书')
  await expect(dialog).toContainText('可选字体')
  await dialog.getByRole('button', { name: '关闭' }).click()
  await options.getByRole('button', { name: '关于句末' }).click()
  await expect(dialog).toContainText(version)
  await expect(dialog).toContainText('离线版')
  await expect(dialog).toContainText('Afterdot')
  await expect(
    dialog.getByRole('button', { name: /账户|账号|购买|登录|订阅|云备份|AI 与隐私|Plus/i }),
  ).toHaveCount(0)
  await dialog.getByRole('button', { name: '开源项目与鸣谢' }).click()
  await expect(dialog).toHaveAccessibleName('开源项目与鸣谢')
  await expect(dialog).toContainText('MPL')
  await dialog.getByRole('button', { name: '返回' }).click()
  await expect(dialog).toHaveAccessibleName('关于句末')
  await dialog.getByRole('button', { name: '关闭' }).click()
  await options.getByRole('button', { name: '语言' }).click()
  await page.getByRole('button', { name: 'English', exact: true }).click()
  await page.getByRole('button', { name: 'Settings', exact: true }).click()
  const english = page.getByRole('navigation', { name: 'Settings options' })
  await expect(
    english.getByRole('button', { name: /Account|Sign in|Subscribe|Cloud backup|AI & privacy|Plus/i }),
  ).toHaveCount(0)
  await english.getByRole('button', { name: 'About Afterdot' }).click()
  await expect(dialog).toContainText('Offline edition')
  await expect(dialog).toContainText(version)
  expect(external).toEqual([])
  expect(await page.pageErrors()).toEqual([])
})
