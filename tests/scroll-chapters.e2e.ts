import { expect, type Page, test } from '@playwright/test'
import type { Paginator } from 'foliate-js/paginator.js'

async function expectHeading(page: Page, title: string) {
  // Read the active document in a single task. Foliate replaces the old
  // chapter iframe between wheel release and the first paint of the new one.
  await expect
    .poll(() =>
      page
        .locator('.book-surface > [flow]')
        .evaluate((el: Paginator) => el.getContents()[0]?.doc?.querySelector('h2')?.textContent),
    )
    .toBe(title)
}

async function readSample(page: Page, book: string[]) {
  await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem('prefs', JSON.stringify({ flow: 'scrolled' }))
  })
  await page.goto('/')
  await page.getByRole('button', { name: '导入', exact: true }).click()
  await page.getByLabel('选择文件').setInputFiles({
    name: 'scroll-chapters.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(book.join('\n')),
  })
  const view = page.locator('.book-surface > [flow]')
  await expect(view).toHaveAttribute('flow', 'scrolled')
  await expectHeading(page, 'Chapter One')
  const frame = page.frames().find((entry) => entry.url().startsWith('blob:'))
  if (!frame) throw new Error('正文尚未载入')
  await frame.evaluate(() => document.fonts.ready.then(() => undefined))
  return { view, frame }
}

test('滚动模式在章末继续上拉或滚轮可切到下一章，回拉返回上一章末尾', async ({ page, hasTouch }) => {
  const { view } = await readSample(page, [
    'Chapter One',
    'A long road leads home.\n'.repeat(50),
    'Chapter Two',
    'A short pause.',
    'Chapter Three',
    'The end.',
  ])
  const atBottom = () => view.evaluate((el: Paginator) => el.end >= el.viewSize - 2)
  const x = (page.viewportSize()?.width ?? 390) / 2
  await page.mouse.move(x, 380)
  await page.mouse.wheel(0, 10000)
  await expect.poll(atBottom).toBe(true)
  const hint = page.locator('.chapter-edge')
  const touch = await page.context().newCDPSession(page)
  const move = (y: number, start = false) =>
    touch.send('Input.dispatchTouchEvent', {
      type: start ? 'touchStart' : 'touchMove',
      touchPoints: [{ x, y }],
    })
  const lift = () => touch.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] })

  if (hasTouch) {
    await move(380, true)
    await move(290)
    await expect(hint).toHaveText('松开进入下一章')
    await move(350)
    await expect(hint).toHaveText('上拉进入下一章')
    await lift()
    await expect(hint).toHaveCount(0)
    await expectHeading(page, 'Chapter One')
    await move(380, true)
    await move(290)
    await expect(hint).toHaveText('松开进入下一章')
    await lift()
  } else {
    // Simulate a fresh wheel notch after momentum from the previous scroll ended.
    await page.waitForTimeout(250)
    await page.mouse.wheel(0, 120)
  }
  await expectHeading(page, 'Chapter Two')
  await expect.poll(atBottom).toBe(true)
  // Foliate holds its navigation lock briefly after loading the new document.
  await page.waitForTimeout(200)
  if (hasTouch) {
    await move(380, true)
    await move(490)
    await expect(hint).toHaveText('松开进入上一章')
    await lift()
  } else await page.mouse.wheel(0, -120)
  await expectHeading(page, 'Chapter One')
  await expect.poll(atBottom).toBe(true)
  await expect(page.locator('.reader-error')).toHaveCount(0)
  expect(await page.pageErrors()).toEqual([])
})

test('滚动模式选文时留在原章，书首和书尾继续滚动也可安全返回', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' })
  const { view, frame } = await readSample(page, ['Chapter One', 'The road home.', 'Chapter Two', 'The end.'])
  const x = (page.viewportSize()?.width ?? 390) / 2
  await page.mouse.move(x, 300)
  await page.mouse.wheel(0, -120)
  await frame
    .locator('p')
    .first()
    .evaluate((p) => {
      const range = document.createRange()
      range.selectNodeContents(p)
      const selection = document.getSelection()
      selection?.removeAllRanges()
      selection?.addRange(range)
    })
  await expect(page.getByRole('toolbar', { name: '选文操作' })).toBeVisible()
  await page.mouse.wheel(0, 120)
  await page.getByRole('button', { name: '取消选文' }).click()
  await expectHeading(page, 'Chapter One')
  await page.mouse.move(x, 300)
  await page.mouse.wheel(0, 120)
  await expectHeading(page, 'Chapter Two')
  await expect(view).not.toHaveAttribute('animated')
  await page.waitForTimeout(220)
  await page.mouse.wheel(0, 120)
  await page.mouse.wheel(0, -120)
  await expectHeading(page, 'Chapter One')
  await expect(page.locator('.reader-error')).toHaveCount(0)
  expect(await page.pageErrors()).toEqual([])
})
