import { expect, test } from '@playwright/test'

for (const flow of ['paginated', 'scrolled']) {
  test(`${flow} 自动注音保留青空原文，支持翻页、纯净模式及行间释义`, async ({ page }) => {
    const requests: string[] = []
    page.on('request', (request) => {
      if (/\/dicts\/ja\/(?:readings|\d+)\.dat$/.test(request.url())) requests.push(request.url())
    })
    await page.addInitScript((flow) => {
      if (window === window.top)
        localStorage.setItem(
          'prefs',
          JSON.stringify({
            profile: 'ja',
            theme: flow === 'scrolled' ? 'dark' : 'light',
            online: false,
            flow,
            study: { ja: { level: 1 } },
          }),
        )
    }, flow)
    await page.goto('/')
    const button = (name: string) => page.getByRole('button', { name, exact: true })
    await button('导入').click()
    const line = '日本語。食べた。来ない。｜山《やま》。'
    await page.getByLabel('选择文件').setInputFiles({
      name: '読み.txt',
      mimeType: 'text/plain',
      buffer: Buffer.from(Array.from({ length: 90 }, (_, i) => line + i).join('\n\n')),
    })
    await expect.poll(() => page.frames().some((f) => f.url().startsWith('blob:'))).toBeTruthy()
    const frame = page.frames().find((f) => f.url().startsWith('blob:'))
    if (!frame) throw new Error('缺少正文')
    await expect(frame.locator('rt').first()).toHaveText('やま')
    const html = await frame.locator('body').innerHTML()
    const labels = () =>
      frame.evaluate(() => {
        const wrapper = window.frameElement?.parentElement
        const clip = wrapper?.parentElement?.getBoundingClientRect()
        if (!wrapper || !clip) return
        const visible = (selector: string) =>
          Array.from(wrapper.querySelectorAll(selector)).filter((node) => {
            const box = node.getBoundingClientRect()
            return (
              box.left >= clip.left &&
              box.right <= clip.right &&
              box.top >= clip.top &&
              box.bottom <= clip.bottom
            )
          })
        const notes = visible('[data-furigana] span')
        const glosses = visible('[data-inline-gloss] span')
        const labels = [...notes, ...glosses]
        const ink = getComputedStyle(document.body).color
        const subtle = labels.every((label) => {
          const style = getComputedStyle(label)
          return style.color === ink && Number(style.opacity) > 0 && Number(style.opacity) < 1
        })
        const bounds = labels.map((n) => n.getBoundingClientRect())
        const overlap = bounds.some((a, i) =>
          bounds
            .slice(i + 1)
            .some(
              (b) =>
                a.left < b.right - 0.1 &&
                b.left < a.right - 0.1 &&
                a.top < b.bottom - 0.1 &&
                b.top < a.bottom - 0.1,
            ),
        )
        return {
          text: notes.map((n) => n.textContent).join(''),
          count: notes.length,
          gloss: glosses.length,
          subtle,
          overlap,
        }
      })
    const open = async () => {
      await button('显示阅读菜单').click()
      await button('阅读设置').click()
      await button('阅读方式').click()
    }
    const close = async () => {
      await page.getByRole('dialog').getByRole('button', { name: '关闭', exact: true }).first().click()
      await button('继续阅读').click()
    }
    await open()
    const modes = page.getByRole('group', { name: '汉字注音' })
    await expect(modes.getByText('关闭')).toHaveAttribute('aria-pressed', 'true')
    expect(requests).toHaveLength(0)
    await modes.getByText('全部').click()
    await close()
    await expect.poll(async () => (await labels())?.text).toContain('にほんごたこ')
    expect((await labels())?.text).not.toContain('やま')
    expect(await frame.locator('body').innerHTML()).toBe(html)
    const firstLine = await frame
      .locator('p')
      .first()
      .evaluate((p) => {
        const first = window.frameElement?.parentElement?.querySelector('[data-furigana] span')
        const iframe = window.frameElement?.getBoundingClientRect()
        const text = p.firstChild
        if (!first || !iframe || !text) return
        const range = document.createRange()
        range.setStart(text, 0)
        range.setEnd(text, 3)
        const base = range.getBoundingClientRect()
        const label = first.getBoundingClientRect()
        return {
          text: first.textContent,
          above: label.bottom < iframe.top + base.top + base.height / 2,
          offset: Math.abs(label.left + label.width / 2 - iframe.left - base.left - base.width / 2),
        }
      })
    expect(firstLine?.text).toBe('にほんご')
    expect(firstLine?.above).toBe(true)
    expect(firstLine?.offset).toBeLessThan(1)
    const origin = () =>
      frame.evaluate(() => {
        const viewport = window.frameElement?.parentElement?.parentElement
        return viewport ? viewport.scrollLeft + viewport.scrollTop : 0
      })
    const before = await origin()
    await page.keyboard.press('PageDown')
    await expect.poll(origin).toBeGreaterThan(before + 150)
    await expect.poll(async () => (await labels())?.count).toBeGreaterThan(8)
    expect(requests).toHaveLength(1)
    expect(requests[0]).toContain('readings.dat')
    await open()
    await modes.getByText('难词').click()
    const pure = page.getByRole('switch', { name: '纯净阅读' })
    await pure.click()
    await expect.poll(async () => (await labels())?.count).toBe(0)
    await pure.click()
    await expect(modes.getByText('难词')).toHaveAttribute('aria-pressed', 'true')
    await page.getByRole('switch', { name: '行间释义' }).click()
    await close()
    await expect.poll(async () => (await labels())?.gloss).toBeGreaterThan(0)
    const state = await labels()
    expect(state?.text).toContain('にほんご')
    expect(state?.text).not.toContain('たこ')
    expect(state?.overlap).toBe(false)
    expect(state?.subtle).toBe(true)
    expect(await frame.locator('body').innerHTML()).toBe(html)
    await frame.evaluate(() => {
      const viewport = window.frameElement?.parentElement?.parentElement?.getBoundingClientRect()
      const line = Array.from(document.querySelectorAll('p')).find((p) => {
        const rect = p.getBoundingClientRect()
        const frame = window.frameElement?.getBoundingClientRect()
        if (!viewport || !frame) return false
        const x = frame.left + rect.left
        const y = frame.top + rect.top
        return x >= viewport.left && x < viewport.right && y >= viewport.top && y < viewport.bottom
      })
      const text = line?.firstChild
      if (!text) throw new Error('当前页没有可选文字')
      document.getSelection()?.setBaseAndExtent(text, 0, text, 3)
    })
    await expect(page.getByRole('toolbar', { name: '选文操作' })).toBeVisible()
    expect(await frame.evaluate(() => document.getSelection()?.toString())).toBe('日本語')
    expect(await page.pageErrors()).toEqual([])
  })
}

test('英语档案保留日语偏好时，跳过读音资源且隐藏选项', async ({ page }) => {
  let requests = 0
  page.on('request', (request) => {
    if (request.url().endsWith('/readings.dat')) requests++
  })
  await page.addInitScript(() => {
    if (window === window.top)
      localStorage.setItem('prefs', JSON.stringify({ profile: 'en', furigana: 'all' }))
  })
  await page.goto('/')
  await page.getByRole('heading', { name: 'The Great Gatsby' }).click()
  for (const name of ['显示阅读菜单', '阅读设置', '阅读方式'])
    await page.getByRole('button', { name, exact: true }).click()
  await expect(page.getByRole('switch', { name: '纯净阅读' })).toBeVisible()
  await expect(page.getByRole('group', { name: '汉字注音' })).toHaveCount(0)
  expect(requests).toBe(0)
})

test('读音包损坏时仍可阅读、显示难词下划线', async ({ page }) => {
  await page.addInitScript(() => {
    if (window === window.top)
      localStorage.setItem(
        'prefs',
        JSON.stringify({ profile: 'ja', furigana: 'all', study: { ja: { level: 1 } } }),
      )
  })
  await page.route('**/ja/readings.dat', (route) => route.fulfill({ body: 'corrupt' }))
  await page.goto('/')
  await page.getByRole('button', { name: '导入', exact: true }).click()
  const request = page.waitForResponse('**/ja/readings.dat')
  await page
    .getByLabel('选择文件')
    .setInputFiles({ name: '日本語.txt', mimeType: 'text/plain', buffer: Buffer.from('日本語を学ぶ。') })
  await request
  const frame = page.frames().find((f) => f.url().startsWith('blob:'))
  if (!frame) throw new Error('缺少正文')
  await expect(frame.locator('p')).toHaveText('日本語を学ぶ。')
  await expect.poll(() => frame.evaluate(() => CSS.highlights.get('afterdot-study')?.size)).toBeGreaterThan(0)
  expect(
    await frame.evaluate(
      () => window.frameElement?.parentElement?.querySelectorAll('[data-furigana] span').length,
    ),
  ).toBe(0)
  expect(await page.pageErrors()).toEqual([])
})
