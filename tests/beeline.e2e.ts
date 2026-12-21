import { expect, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'

function makeRubyEpub() {
  const content = `<?xml version="1.0" encoding="utf-8"?>
<html xmlns="http://www.w3.org/1999/xhtml"><head><title>Ruby</title></head><body>
<p><ruby>吾輩<rt>わがはい</rt></ruby>は<ruby>猫<rt>ねこ</rt></ruby>である。名前はまだ無い。どこで生れたかとんと見当がつかぬ。</p>
<p>何でも薄暗いじめじめした所でニャーニャー泣いていた事だけは記憶している。</p>
</body></html>`
  const opf = `<?xml version="1.0" encoding="utf-8"?>
<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
<metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">urn:uuid:beeline-ja</dc:identifier><dc:title>Ruby Test</dc:title><dc:language>ja</dc:language></metadata>
<manifest><item id="c1" href="c1.xhtml" media-type="application/xhtml+xml"/><item id="nav" href="nav.xhtml" media-type="application/xhtml+xml" properties="nav"/></manifest>
<spine><itemref idref="c1"/></spine></package>`
  const nav = `<?xml version="1.0" encoding="utf-8"?><html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><body><nav epub:type="toc"><ol><li><a href="c1.xhtml">第一章</a></li></ol></nav></body></html>`
  return Buffer.from(
    zipSync(
      {
        mimetype: [strToU8('application/epub+zip'), { level: 0 }],
        'META-INF/container.xml': strToU8(
          '<?xml version="1.0"?><container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="OEBPS/content.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
        ),
        'OEBPS/content.opf': strToU8(opf),
        'OEBPS/nav.xhtml': strToU8(nav),
        'OEBPS/c1.xhtml': strToU8(content),
      },
      { level: 0 },
    ),
  )
}

test('BeeLine 默认关闭，开启后零 DOM 污染渲染 4 组行渐变，与虚词退后互斥且受纯净阅读静音', async ({
  page,
}, testInfo) => {
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const guideGroup = page.getByRole('group', { name: '阅读辅助着色' })
  const offBtn = guideGroup.getByRole('button', { name: '关闭', exact: true })
  const lineBtn = guideGroup.getByRole('button', { name: '换行防串行', exact: true })
  const dimBtn = guideGroup.getByRole('button', { name: '淡化小词', exact: true })
  const pureSwitch = page.getByRole('switch', { name: '纯净阅读' })

  await page.goto('/')
  await button('跳过引导').click()
  await page.getByRole('heading', { name: 'Pride and Prejudice' }).click()
  await page.waitForSelector('.book-surface > *')

  const getFrame = () => page.frames().find((candidate) => candidate.url().startsWith('blob:'))
  const snapshot = async () => {
    const frame = getFrame()
    if (!frame) return null
    return frame.evaluate(() => {
      const beelineCount = [0, 1, 2, 3].reduce(
        (sum, idx) => sum + (CSS.highlights.get(`afterdot-beeline-${idx}`)?.size ?? 0),
        0,
      )
      return {
        beelineCount,
        posCount: CSS.highlights.get('afterdot-pos-calm')?.size ?? 0,
        spans: document.body.querySelectorAll('span[data-beeline], font').length,
        nodes: document.body.querySelectorAll('*').length,
      }
    })
  }

  const initial = await snapshot()
  expect(initial).toMatchObject({ beelineCount: 0, posCount: 0, spans: 0 })

  await button('显示阅读菜单').click()
  await button('阅读设置').click()
  await button('阅读方式').click()
  await expect(offBtn).toHaveAttribute('aria-pressed', 'true')
  await expect(lineBtn).toHaveAttribute('aria-pressed', 'false')
  await expect(dimBtn).toHaveAttribute('aria-pressed', 'false')

  const start = Date.now()
  await lineBtn.click()
  await expect.poll(async () => (await snapshot())?.beelineCount ?? 0).toBeGreaterThan(0)
  const renderMs = Date.now() - start
  const active = await snapshot()
  expect(active?.nodes).toBe(initial?.nodes)
  expect(active?.posCount).toBe(0)
  console.info(`[beeline-en:${testInfo.project.name}] ranges=${active?.beelineCount} elapsed=${renderMs}ms`)

  // Segmented selection switches cleanly from line guide to dim common words.
  await dimBtn.click()
  await expect(lineBtn).toHaveAttribute('aria-pressed', 'false')
  await expect(dimBtn).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(snapshot).toMatchObject({ beelineCount: 0, posCount: expect.any(Number) })
  await expect.poll(async () => (await snapshot())?.posCount ?? 0).toBeGreaterThan(0)

  // Pure mode mutes active tint and restores it when turned off.
  await pureSwitch.click()
  await expect(offBtn).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(snapshot).toMatchObject({ beelineCount: 0, posCount: 0 })
  await pureSwitch.click()
  await expect(dimBtn).toHaveAttribute('aria-pressed', 'true')
  await expect.poll(async () => (await snapshot())?.posCount ?? 0).toBeGreaterThan(0)

  // Switch back to line guide and disable cleanly.
  await lineBtn.click()
  await expect.poll(async () => (await snapshot())?.beelineCount ?? 0).toBeGreaterThan(0)
  await offBtn.click()
  await expect.poll(snapshot).toMatchObject({ beelineCount: 0, posCount: 0 })
  expect(await page.pageErrors()).toEqual([])
})

test('日语含 ruby/rt 的章节开启 BeeLine 不染色注音且不报错', async ({ page }, testInfo) => {
  await page.addInitScript(() => {
    if (window === window.top) localStorage.setItem('prefs', JSON.stringify({ profile: 'ja' }))
  })
  await page.goto('/')
  await page.getByRole('button', { name: '导入', exact: true }).click()
  await page.getByLabel('选择文件').setInputFiles({
    name: 'ruby-beeline.epub',
    mimeType: 'application/epub+zip',
    buffer: makeRubyEpub(),
  })
  await page.waitForSelector('.book-surface > *')

  await page.getByRole('button', { name: '显示阅读菜单', exact: true }).click()
  await page.getByRole('button', { name: '阅读设置', exact: true }).click()
  await page.getByRole('button', { name: '阅读方式', exact: true }).click()
  const guideGroup = page.getByRole('group', { name: '阅读辅助着色' })
  await expect(guideGroup.getByRole('button', { name: '淡化小词', exact: true })).toHaveCount(0)

  const start = Date.now()
  await guideGroup.getByRole('button', { name: '换行防串行', exact: true }).click()
  const inspect = async () => {
    const frame = page.frames().find((candidate) => candidate.url().startsWith('blob:'))
    if (!frame) return null
    return frame.evaluate(() => {
      let total = 0
      let hitRt = false
      for (let i = 0; i < 4; i++) {
        const mark = CSS.highlights.get(`afterdot-beeline-${i}`)
        if (!mark) continue
        total += mark.size
        for (const range of mark) {
          if (range.startContainer.parentElement?.closest('rt, rp')) hitRt = true
        }
      }
      return { total, hitRt }
    })
  }
  await expect.poll(async () => (await inspect())?.total ?? 0).toBeGreaterThan(0)
  const result = await inspect()
  const elapsed = Date.now() - start
  console.info(`[beeline-ja:${testInfo.project.name}] ranges=${result?.total} elapsed=${elapsed}ms`)
  expect(result?.hitRt).toBe(false)
  expect(await page.pageErrors()).toEqual([])
})

for (const flow of ['paginated', 'scrolled'] as const) {
  test(`BeeLine 长章节（>12000字）${flow} 模式仅测算可见视口且单次计算 <16ms`, async ({ page }, testInfo) => {
    const paragraphs = Array.from(
      { length: 180 },
      (_, i) =>
        `Paragraph ${i + 1}: It is a truth universally acknowledged that a careful reader benefits from calm spacing and steady visual anchors across long narrative passages without any layout thrashing.`,
    )
    const text = paragraphs.join('\n\n')
    expect(text.length).toBeGreaterThan(12000)

    await page.addInitScript((mode) => {
      if (window === window.top) localStorage.setItem('prefs', JSON.stringify({ flow: mode }))
    }, flow)
    await page.goto('/')
    await page.getByRole('button', { name: '导入', exact: true }).click()
    await page.getByLabel('选择文件').setInputFiles({
      name: `long-beeline-${flow}.txt`,
      mimeType: 'text/plain',
      buffer: Buffer.from(text),
    })
    await expect(page.locator('.book-surface > [flow]')).toHaveAttribute('flow', flow)

    const frame = page.frames().find((candidate) => candidate.url().startsWith('blob:'))
    if (!frame) throw new Error('missing chapter frame')
    await frame.evaluate(() => {
      const orig = Range.prototype.getClientRects
      const stats = { calls: 0, layoutMs: 0 }
      Object.defineProperty(window, '__beelineStats', { value: stats, configurable: true })
      Range.prototype.getClientRects = function (...args) {
        const t0 = performance.now()
        const result = orig.apply(this, args)
        stats.calls++
        stats.layoutMs += performance.now() - t0
        return result
      }
    })

    await page.getByRole('button', { name: '显示阅读菜单', exact: true }).click()
    await page.getByRole('button', { name: '阅读设置', exact: true }).click()
    await page.getByRole('button', { name: '阅读方式', exact: true }).click()
    await page
      .getByRole('group', { name: '阅读辅助着色' })
      .getByRole('button', { name: '换行防串行', exact: true })
      .click()

    const measure = () =>
      frame.evaluate(() => {
        const ranges = [0, 1, 2, 3].reduce(
          (sum, idx) => sum + (CSS.highlights.get(`afterdot-beeline-${idx}`)?.size ?? 0),
          0,
        )
        const stats = Reflect.get(window, '__beelineStats') as { calls: number; layoutMs: number }
        return { ranges, calls: stats.calls, layoutMs: Number(stats.layoutMs.toFixed(2)) }
      })

    await expect.poll(async () => (await measure()).ranges).toBeGreaterThan(0)
    const result = await measure()
    console.info(
      `[beeline-long:${flow}:${testInfo.project.name}] chars=${text.length} ranges=${result.ranges} getClientRectsCalls=${result.calls} layoutMs=${result.layoutMs}ms`,
    )
    expect(result.ranges).toBeGreaterThan(0)
    expect(result.layoutMs).toBeLessThan(16)
    // Confirm sublinear line search: far below 34,270 chars (O(lines * log chars)).
    expect(result.calls).toBeLessThan(500)
    expect(await page.pageErrors()).toEqual([])
  })
}
