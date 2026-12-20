import { expect, test } from '@playwright/test'

test('英日全本的详情按语言显示篇幅、章节、文件大小，取消删除回到详情', async ({ page, hasTouch }) => {
  await page.goto('/')
  if (hasTouch) await page.getByRole('button', { name: /日语/ }).click()
  await page.getByRole('button', { name: '跳过引导' }).click()
  const title = hasTouch ? '坊っちゃん' : 'Alice’s Adventures in Wonderland'
  await page.getByRole('button', { name: `管理 ${title}` }).click()
  const details = page.getByRole('dialog', { name: '书籍详情' })
  await expect(details).toContainText(hasTouch ? '估算字数' : '估算词数')
  await expect(details).toContainText(/TXT · [\d.]+ KB/)
  await expect(details.getByRole('definition')).toHaveText([
    /^\d{2},\d{3}$/,
    hasTouch ? '11' : '12',
    '0',
    '0%',
  ])
  await details.getByRole('button', { name: '移除书籍' }).click()
  await page.getByRole('button', { name: '取消' }).click()
  await expect(details).toBeVisible()
  await details.getByRole('button', { name: '关闭' }).click()
  await expect(page.getByRole('heading', { name: title })).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})
