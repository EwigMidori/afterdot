import { expect, test } from '@playwright/test'
import type { Paginator } from 'foliate-js/paginator.js'

test.use({ hasTouch: true })
test('分页短滑、慢拖、页边起滑与连续快翻，回拉和选文保留原页', async ({ page }) => {
  await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem('prefs', '{}')
  })
  await page.goto('/')
  await page.getByRole('heading', { name: /Alice/ }).click()
  const view = page.locator('.book-surface > [flow]')
  const position = () => view.evaluate((el: Paginator) => el.page)
  await expect.poll(position).toBe(1)
  const touch = await page.context().newCDPSession(page)
  const bounds = await page.locator('.book-surface').boundingBox()
  if (!bounds) throw new Error('未显示书页')
  const center = bounds.x + bounds.width / 2
  const right = bounds.x + bounds.width
  const swipe = async (
    from: number,
    to: number,
    options: { hold?: boolean; dy?: number; undo?: boolean } = {},
  ) => {
    const point = (x: number, y = 380) => [{ x, y }]
    const time = Date.now() / 1000
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchStart',
      touchPoints: point(from),
      timestamp: time,
    })
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchMove',
      timestamp: time + 0.04,
      touchPoints: point(to, 380 + (options.dy ?? 0)),
    })
    // Ensure the final velocity is negligible even on high-refresh displays.
    if (options.hold) await page.waitForTimeout(260)
    if (options.hold || options.undo) {
      await touch.send('Input.dispatchTouchEvent', {
        type: 'touchMove',
        touchPoints: point(options.undo ? from : to - 1),
      })
    }
    await touch.send('Input.dispatchTouchEvent', {
      type: 'touchEnd',
      touchPoints: [],
      timestamp: time + (options.hold ? 0.38 : 0.08),
    })
  }
  try {
    await swipe(center, center - (bounds.width > 500 ? 84 : 60), { hold: true })
    await expect.poll(position).toBe(2)
    await swipe(center, center - 40)
    await swipe(center, center - 48)
    await expect.poll(position).toBe(4)
    await swipe(right - 10, right - 94)
    await expect.poll(position).toBe(5)
    await swipe(center, center + 95)
    await expect.poll(position).toBe(4)
    await swipe(center + 55, center - 130, { undo: true })
    await swipe(center, center - 65, { dy: 160 })
    await expect.poll(position).toBe(4)
    await page.emulateMedia({ reducedMotion: 'reduce' })
    await expect(view).not.toHaveAttribute('animated')
    await swipe(center, center + 95)
    await expect.poll(position).toBe(3)
    await view.evaluate((el: Paginator) => {
      const doc = el.getContents()[0].doc
      const start = doc.defaultView?.frameElement?.getBoundingClientRect().left ?? 0
      const text = Array.from(doc.querySelectorAll('p')).find((p) => {
        const x = p.getBoundingClientRect().left + start
        return x > 0 && x < window.innerWidth
      })
      if (!text) throw new Error('当前页没有可选文字')
      const range = doc.createRange()
      range.selectNodeContents(text)
      doc.getSelection()?.removeAllRanges()
      doc.getSelection()?.addRange(range)
    })
    await expect(page.getByRole('toolbar', { name: '选文操作' })).toBeVisible()
    await swipe(center, center - 128)
    await expect.poll(position).toBe(3)
    await page.getByRole('button', { name: '取消选文' }).click()
    await page.emulateMedia({ reducedMotion: 'no-preference' })
    await expect(view).toHaveAttribute('animated')
    await swipe(center, center - 115)
    await page.keyboard.press('Escape')
    await expect(page.getByRole('heading', { name: '书架' })).toBeVisible()
    await page.waitForTimeout(350)
    expect(await page.pageErrors()).toEqual([])
  } finally {
    await touch.detach()
  }
})
