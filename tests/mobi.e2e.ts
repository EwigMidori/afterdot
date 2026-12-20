import { expect, test } from '@playwright/test'

// Original uncompressed PalmDOC sample. Reading this test needs no downloads.
function sample() {
  const text = Buffer.from(
    '<html><body><p>River at dawn.</p><script>window.open("https://example.org")</script>' +
      '<a href="https://example.org">Outside</a><mbp:pagebreak/>' +
      '<p>The early light touched the shore.</p><mbp:pagebreak/></body></html>',
  )
  const directory = Buffer.alloc(96)
  directory.write('BOOKMOBI', 60)
  directory.writeUInt16BE(2, 76)
  directory.writeUInt32BE(96, 78)
  directory.writeUInt32BE(416, 86)
  const header = Buffer.alloc(320)
  header.writeUInt16BE(1)
  header.writeUInt32BE(text.length, 4)
  header.writeUInt16BE(1, 8)
  header.writeUInt16BE(4096, 10)
  header.write('MOBI', 16)
  header.writeUInt32BE(232, 20)
  header.writeUInt32BE(65001, 28)
  header.writeUInt32BE(6, 36)
  header.writeUInt32BE(248, 84)
  header.writeUInt32BE(10, 88)
  header.write('River Test', 248)
  return Buffer.concat([directory, header, text])
}

test('MOBI 缺少目录时按节阅读，过滤活动内容，重新打开保留书签', async ({ page }) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  await page.goto('/')
  await button('跳过引导').click()
  await button('导入').click()
  const file = page.getByLabel('选择文件')
  const data = { name: 'river.MOBI', mimeType: 'application/octet-stream', buffer: sample() }
  const locked = sample()
  locked.writeUInt16BE(1, 108)
  await file.setInputFiles({ ...data, buffer: locked })
  await expect(page.getByRole('alert')).toContainText('已加密')
  await file.setInputFiles(data)
  const chapter = async () => {
    await expect.poll(() => page.frames().some((f) => f.url().startsWith('blob:'))).toBe(true)
    const frame = page.frames().find((f) => f.url().startsWith('blob:'))
    if (!frame) throw new Error('未显示正文')
    return frame
  }
  const first = await chapter()
  await expect(first.locator('body')).toContainText('River at dawn.')
  await expect(first.locator('script,a[href]')).toHaveCount(0)
  await button('显示阅读菜单').click()
  await button('目录与书签').click()
  await expect(page.locator('.chapters button')).toHaveCount(2)
  await button('第 2 节').click()
  await expect.poll(() => first.isDetached()).toBe(true)
  await expect((await chapter()).locator('body')).toContainText('early light')
  await button('显示阅读菜单').click()
  await expect(button('下一页')).toBeDisabled()
  await button('添加书签').click()
  await expect(button('移除书签')).toBeVisible()
  await page.reload()
  await expect((await chapter()).locator('body')).toContainText('early light')
  await button('显示阅读菜单').click()
  await expect(button('移除书签')).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})
