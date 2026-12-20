import { expect, test } from '@playwright/test'

for (const flow of ['paginated', 'scrolled']) {
  test(`${flow} 跳至长章末尾后仅标记附近难词，返回首页恢复首段提示`, async ({ page }) => {
    await page.addInitScript((flow) => {
      if (window === window.top)
        localStorage.setItem('prefs', JSON.stringify({ flow, study: { en: { level: 1 } } }))
    }, flow)
    await page.goto('/')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('导入').click()
    const lines = Array.from({ length: 360 }, (_, i) => `A universally acknowledged truth, number ${i}.`)
    await page.getByLabel('选择文件').setInputFiles({
      name: 'hints.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(lines.join('\n\n')),
    })
    await expect(page.locator('.book-surface > [flow]')).toHaveAttribute('flow', flow)
    const state = async () => {
      const frame = page.frames().find((candidate) => candidate.url().startsWith('blob:'))
      if (!frame) return null
      return frame.evaluate(() => {
        const marks = CSS.highlights.get('afterdot-study')
        if (!marks) return null
        const nodes = Array.from(marks, (range) => range.startContainer.parentElement)
        return {
          first: nodes.includes(document.querySelector('p')),
          last: nodes.includes(document.querySelector('p:last-of-type')),
          count: marks.size,
        }
      })
    }
    await expect.poll(state).toMatchObject({ first: true, last: false })
    await button('显示阅读菜单').click()
    const slider = page.getByRole('slider', { name: '阅读进度' })
    await slider.press('End')
    await expect.poll(state).toMatchObject({ first: false, last: true })
    expect((await state())?.count).toBeLessThan(100)
    await slider.press('Home')
    await expect.poll(state).toMatchObject({ first: true, last: false })
    await button('阅读设置').click()
    await button('阅读方式').click()
    await page.getByRole('switch', { name: '纯净阅读' }).click()
    await expect.poll(state).toBeNull()
    await page.getByRole('switch', { name: '纯净阅读' }).click()
    await expect.poll(state).toMatchObject({ first: true, last: false })
    expect(await page.pageErrors()).toEqual([])
  })
}
