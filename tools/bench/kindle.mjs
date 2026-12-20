import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

// Production UI smoke test using the Gutenberg editions listed in README.md.
const root = resolve('artifacts/.work/books')
const output = resolve('artifacts/.work/kindle', process.env.BENCH_DESKTOP ? 'desktop' : 'phone')
const desktop = Boolean(process.env.BENCH_DESKTOP)
const origin = 'http://127.0.0.1:4218'
await mkdir(output, { recursive: true })

async function scan() {
  const reader = document.querySelector('sl-chapter-paginator')
  const stats = { sections: 0, images: 0, failed: 0, notes: 0, ruby: 0 }
  for (const [index, section] of reader.sections.entries()) {
    if (section.linear === 'no') continue
    await reader.goTo({ index })
    const current = reader.getContents()[0]
    if (current.index !== index) throw new Error('Wrong section ' + index)
    const doc = current.doc
    if (doc.querySelector('script, iframe, a[href], base, [onclick], [onload]'))
      throw new Error('Unexpected active markup')
    stats.sections++
    stats.notes += doc.querySelectorAll('[data-afterdot-note]').length
    stats.ruby += doc.querySelectorAll('rt').length
    for (const image of doc.querySelectorAll('img, svg image')) {
      stats.images++
      try {
        if (image.localName === 'img') {
          await image.decode()
          if (!image.naturalWidth || !image.naturalHeight) stats.failed++
        } else {
          const url = image.href.baseVal
          if (!url.startsWith('blob:')) throw new Error('Missing local image')
          const bitmap = await createImageBitmap(await (await fetch(url)).blob())
          bitmap.close()
        }
      } catch {
        stats.failed++
      }
    }
  }
  return stats
}

async function inspect(browser, name) {
  const page = await browser.newPage({
    viewport: desktop ? { width: 1100, height: 780 } : { width: 390, height: 844 },
    hasTouch: !desktop,
    isMobile: !desktop,
    reducedMotion: 'reduce',
  })
  const errors = []
  page.on('pageerror', (error) => errors.push(error.message))
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(origin + '/') || /^(blob|data):/.test(url)) return route.continue()
    errors.push('External request')
    return route.abort()
  })
  const button = (label) => page.getByRole('button', { name: label, exact: true })
  const shot = (stage) => page.screenshot({ path: resolve(output, name + '-' + stage + '.png') })
  page.setDefaultTimeout(10000)
  try {
    await page.addInitScript((profile) => {
      if (window === window.top) localStorage.setItem('prefs', JSON.stringify({ profile }))
    }, name.startsWith('34084') ? 'ja' : 'en')
    await page.goto(origin)
    await button('导入').click()
    await page.getByLabel('选择文件').setInputFiles(resolve(root, name))
    await page.locator('sl-chapter-paginator').waitFor()
    await page.locator('.reader-error').waitFor({ state: 'hidden' })
    const stats = await page.evaluate(scan)
    assert.equal(stats.failed, 0, name + ' failed to decode images')
    assert.ok(stats.images > 0)
    if (name === '34084.azw3') assert.ok(stats.ruby > 0)
    if (name.startsWith('6130')) {
      await button('显示阅读菜单').click()
      await button('目录与书签').click()
      await button('BOOK I.').click()
      const marker = async () => {
        const frame = page.frames().find((f) => f.url().startsWith('blob:'))
        if (!frame) return
        return frame.evaluate(() => {
          const link = Array.from(document.querySelectorAll('[data-afterdot-note]')).find(
            (element) => element.textContent.trim() === '[40]',
          )
          if (!link) return
          const rect = (link.querySelector('sup') ?? link).getBoundingClientRect()
          const box = window.frameElement.getBoundingClientRect()
          return { x: rect.left + box.x + rect.width / 2, y: rect.top + box.y + rect.height / 2 }
        })
      }
      await page.waitForFunction(() =>
        document.querySelector('sl-chapter-paginator').getContents()[0]?.doc.querySelector('[data-afterdot-note]'))
      await page.waitForTimeout(350)
      const point = await marker()
      assert.ok(point)
      await shot('body')
      if (desktop) await page.mouse.click(point.x, point.y)
      else await page.touchscreen.tap(point.x, point.y)
      await page.getByRole('dialog').getByText(/The following argument of the Iliad/).waitFor()
      await shot('note')
      await page.keyboard.press('Escape')
      await page.getByRole('dialog').waitFor({ state: 'detached' })
      assert.deepEqual(await marker(), point)
      assert.equal(await page.locator('.annotation').count(), 0)
    }
    assert.deepEqual(errors, [])
    return stats
  } catch (error) {
    await shot('failure')
    throw error
  } finally {
    await page.close()
  }
}

const server = await preview({ preview: { host: '127.0.0.1', port: 4218, strictPort: true } })
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.SLREADER_CHROMIUM })
  const results = {}
  for (const name of ['34084.mobi', '34084.azw3', '6130.mobi', '6130.azw3']) {
    results[name] = await inspect(browser, name)
    console.log(name, results[name])
  }
  await writeFile(resolve(output, 'results.json'), JSON.stringify(results, null, 2))
} finally {
  await browser?.close()
  await server.close()
}
