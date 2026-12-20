import { expect, test } from '@playwright/test'

test('冷启动和再次分享时逐本校验、导入和清理', async ({ page }) => {
  await page.addInitScript(() => {
    if (window !== window.top) return
    const bytes = new TextEncoder().encode('She opened a book.')
    const queue = new Map([
      ['a', 'Morning.txt'],
      ['b', 'Broken.epub'],
      ['c', 'Copy.txt'],
    ])
    const invoke = async (command: string, params: { id: string }) => {
      if (command === 'shared_list')
        return Array.from(queue, ([id, name]) => ({ id, name, size: bytes.length }))
      if (command === 'shared_read') return params.id === 'c' ? new ArrayBuffer(0) : bytes.buffer
      if (command === 'shared_remove') return queue.delete(params.id)
      if (command === 'library_load') return { books: [], words: [], revision: 1, assets: {} }
      if (command === 'library_stage' || command === 'library_write') return null
      throw new Error(command)
    }
    window.addEventListener('test-share', () => {
      queue.set('d', 'Evening.txt')
      window.dispatchEvent(new Event('shared-books'))
    })
    Object.assign(window, { isTauri: true, __TAURI_INTERNALS__: { invoke } })
  })
  await page.goto('/')
  await page.getByRole('button', { name: '跳过引导' }).click()
  const dialog = page.getByRole('dialog', { name: '接收分享的书籍' })
  const button = (name: string) => dialog.getByRole('button', { name, exact: true })
  await expect(dialog).toContainText('导入到英语书架')
  await button('导入').click()
  await expect(dialog).toContainText('书籍损坏或格式有误')
  await expect(dialog).toContainText('书架已有相同文件')
  await expect(dialog).toContainText('已导入')
  await button('完成').click()
  await expect(page.getByRole('heading', { name: 'Morning' })).toBeVisible()
  await page.evaluate(() => window.dispatchEvent(new Event('test-share')))
  await expect(dialog).toContainText('Evening.txt')
  await expect(dialog).not.toContainText('Morning.txt')
  await button('导入').click()
  await button('完成').click()
  await expect(page.getByRole('heading', { name: 'Evening' })).toBeVisible()
  expect(await page.pageErrors()).toEqual([])
})
