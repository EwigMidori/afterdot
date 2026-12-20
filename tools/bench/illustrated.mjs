// Use Project Gutenberg EPUB3 files from https://www.gutenberg.org/cache/epub/{id}/pg{id}-images-3.epub
// Save them as artifacts/.work/books/{id}.epub. Optional BENCH_DESKTOP=1 runs at 1100x780.
// The import goes through the UI. Foliate seeks place the real references on-screen,
// then we tap actual rendered glyphs and check the position after closing the dialog.
import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { createServer } from 'vite'

const desktop = Boolean(process.env.BENCH_DESKTOP)
const port = 5183,
  base = 'http://127.0.0.1:' + port,
  root = resolve('artifacts/.work/books'),
  output = resolve('artifacts/.work/illustrated', desktop ? 'desktop' : 'phone')
await mkdir(output, { recursive: true })
const server = await createServer({
  cacheDir: resolve(output, 'vite-cache'),
  server: { watch: null, host: '127.0.0.1', port, strictPort: true, hmr: false },
})
await server.listen()
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.SLREADER_CHROMIUM })
  for (const id of [6130, 10636, 12254]) {
    const page = await browser.newPage({
      viewport: desktop ? { width: 1100, height: 780 } : { width: 390, height: 844 },
      isMobile: !desktop,
      hasTouch: !desktop,
      reducedMotion: 'reduce',
    })
    const errors = [],
      requests = []
    page.on('response', (r) => {
      if (r.status() >= 400) errors.push(r.status() + ': ' + r.url())
    })
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 100))
    })
    page.on('pageerror', (e) => errors.push(e.message))
    await page.route('**/*', (r) => {
      const u = r.request().url()
      if (u.startsWith(base + '/') || /^(blob|data):/.test(u)) return r.continue()
      requests.push(u)
      return r.abort()
    })
    page.setDefaultTimeout(6000)
    const btn = (name) => page.getByRole('button', { name, exact: true })
    const shot = (name) => page.screenshot({ path: resolve(output, id + '-' + name + '.png') })
    const frame = () => page.frames().find((f) => f.url().startsWith('blob:'))
    try {
      await page.goto(base)
      await btn('跳过引导').click()
      await btn('导入').click()
      const start = Date.now()
      await page.getByLabel('选择文件').setInputFiles(resolve(root, id + '.epub'))
      await page.waitForSelector('.book-surface > *')
      await page.waitForFunction(() => !document.querySelector('.reader-error'))
      const imported = Date.now() - start
      console.log(id, 'import', imported)
      await page.waitForTimeout(240)
      await shot('cover')

      const go = async (index, selector) => {
        await page.evaluate(
          async ([index, selector]) => {
            const p = document.querySelector('sl-chapter-paginator')
            await p.goTo({ index, anchor: (doc) => doc.querySelector(selector) })
            const current = p.getContents()[0]
            if (current.index !== index || !current.doc.querySelector(selector))
              throw new Error('missing target ' + selector)
            await current.doc.fonts.ready
            await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          },
          [index, selector],
        )
      }
      const rect = async (selector) =>
        frame()
          .locator(selector)
          .first()
          .evaluate((a) => {
            const b = (a.querySelector('sup') ?? a).getClientRects()[0]
            const box = window.frameElement.getBoundingClientRect()
            return { x: box.x + b.left + b.width / 2, y: box.y + b.top + b.height / 2 }
          })
      const previews = []
      const preview = async (selector, name, phrase) => {
        const pt = await rect(selector)
        await shot(name + '-body')
        const then = Date.now()
        if (desktop) await page.mouse.click(pt.x, pt.y)
        else await page.touchscreen.tap(pt.x, pt.y)
        const dialog = page.getByRole('dialog')
        if (phrase) await dialog.getByText(phrase, { exact: false }).waitFor()
        else await dialog.locator('img').evaluate((i) => i.decode())
        const elapsed = Date.now() - then
        previews.push({ name, elapsed, chars: (await dialog.innerText()).length })
        await shot(name)
        if (id === 6130) {
          const scroll = dialog.locator('[aria-live]')
          await scroll.evaluate((el) => (el.scrollTop = el.scrollHeight))
          await shot(name + '-end')
        }
        await page.keyboard.press('Escape')
        await dialog.waitFor({ state: 'detached' })
        assert.deepEqual(await rect(selector), pt)
        assert.equal(await page.locator('.annotation').count(), 0)
        await shot(name + '-back')
      }
      if (id === 12254) {
        await go(1, 'a[data-afterdot-plate]')
        await preview('a[data-afterdot-plate]', 'plate')
      }
      const ref = id === 6130 ? '#fnref1' : id === 10636 ? '#FNanchor_1' : 'a[data-afterdot-note]'
      await go(id === 12254 ? 5 : 3, ref)
      await preview(
        ref,
        'note',
        id === 6130
          ? 'Doctrine of the Incarnation'
          : id === 10636
            ? 'Miss Yule has written'
            : 'Gopher is supposed',
      )
      await go(id === 6130 ? 5 : id === 10636 ? 16 : 5, 'img')
      await shot('illustration')
      if (id === 6130) {
        await go(5, '#chap01')
        assert.equal(
          await frame()
            .locator('#fnref40')
            .evaluate((el) => getComputedStyle(el.closest('p')).textAlign),
          'center',
        )
        assert.equal(
          await frame()
            .locator('p.letter')
            .first()
            .evaluate((el) => getComputedStyle(el).textAlign),
          'start',
        )
        await preview('#fnref40', 'argument', 'The following argument of the Iliad')
      }

      const report = await page.evaluate(async () => {
        const p = document.querySelector('sl-chapter-paginator')
        const results = []
        for (let index = 0; index < p.sections.length; index++) {
          const start = performance.now()
          if (p.sections[index].linear === 'no') continue
          await p.goTo({ index })
          const c = p.getContents()[0]
          if (index !== c.index) throw new Error('Failed to navigate to section ' + index)
          const { doc } = c
          await doc.fonts.ready
          const imgs = Array.from(doc.images)
          await Promise.allSettled(imgs.map((i) => i.decode()))
          await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))
          const images = imgs.map((i) => {
            const b = i.getBoundingClientRect(),
              a = i.naturalWidth / i.naturalHeight,
              px = b.left % p.size
            return {
              broken: !i.naturalWidth,
              empty: b.height * b.width === 0,
              excess: +(b.height - b.width / a).toFixed(2),
              x: Math.round(px),
              y: Math.round(b.top),
              w: Math.round(b.width),
              h: Math.round(b.height),
              w0: i.naturalWidth,
              h0: i.naturalHeight,
              overflow: Math.ceil(px + b.width - p.size),
              name: i.alt.slice(0, 45),
            }
          })
          const refs = doc.querySelectorAll('a[data-afterdot-note]').length
          results.push({
            index,
            refs,
            elapsed: Math.round(performance.now() - start),
            images,
            chars: doc.body.textContent.length,
            size: p.size,
          })
        }
        return results
      })
      const images = report.flatMap((r) => r.images)
      const times = report.map((r) => r.elapsed).sort((a, b) => a - b)
      const summary = {
        id,
        imported,
        sections: report.length,
        images: images.length,
        broken: images.filter((i) => i.broken || i.empty).length,
        excess: images.filter((i) => i.excess > 60).length,
        overflow: images.filter((i) => i.overflow > 1).length,
        refs: report.reduce((s, r) => s + r.refs, 0),
        p50: times[Math.floor(times.length * 0.5)],
        p95: times[Math.floor(times.length * 0.95)],
        max: times.at(-1),
      }
      console.log(summary)
      await writeFile(
        resolve(output, id + '-metrics.json'),
        JSON.stringify({ summary, previews, report }, null, 2),
      )
      assert.equal(summary.broken, 0)
      assert.equal(summary.overflow, 0)
      assert.equal(summary.excess, 0)
      assert.ok(summary.refs > 0)
      assert.ok(summary.images > 0)

      assert.deepEqual(errors, [])
      assert.deepEqual(requests, [])
    } catch (e) {
      console.error(e, errors, requests)
      process.exitCode = 1
      await shot('failure')
    } finally {
      await page.close()
    }
  }
} finally {
  await browser?.close()
  await server.close()
}
