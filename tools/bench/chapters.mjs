import assert from 'node:assert/strict'
import { mkdir, writeFile } from 'node:fs/promises'
import { resolve } from 'node:path'
import { chromium } from '@playwright/test'
import { preview } from 'vite'

// Profile the production reader, including the work it schedules after a jump.
// Reuse the same copy of PG 10636 as illustrated.mjs. All timings are milliseconds.
const output = resolve('artifacts/.work/reader-bench')
const file = resolve('artifacts/.work/books/10636.epub')
const viewport = process.env.BENCH_DESKTOP ? { width: 1100, height: 780 } : { width: 390, height: 844 }
const flow = process.env.BENCH_SCROLL ? 'scrolled' : 'paginated'
const rounds = 5
const origin = 'http://127.0.0.1:4214'
const folder = process.argv[2] || 'latest'
assert.match(folder, /^[a-zA-Z0-9_-]+$/)
const destination = resolve(output, folder)
await mkdir(destination, { recursive: true })

async function jump(index) {
  const renderer = document.querySelector('sl-chapter-paginator')
  const section = renderer.sections[index]
  if (!section || renderer.getContents()[0].index === index) throw new Error('Expected a different section')
  const load = section.load
  let loaded, parsed, rendered
  section.load = async (...args) => {
    const result = await load.apply(section, args)
    loaded = performance.now()
    return result
  }
  renderer.addEventListener(
    'load',
    () => {
      parsed = performance.now()
    },
    { once: true },
  )
  renderer.addEventListener(
    'create-overlayer',
    () => {
      rendered = performance.now()
    },
    { once: true },
  )
  try {
    const start = performance.now()
    await renderer.goTo({ index })
    const located = performance.now()
    const current = renderer.getContents()[0]
    if (current.index !== index || !rendered || !parsed || !loaded) throw new Error('Missing chapter event')
    await current.doc.fonts.ready
    await Promise.allSettled([...current.doc.images].map((img) => img.decode()))
    await new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done)))
    const end = performance.now()
    return {
      total: end - start,
      resources: loaded - start,
      iframe: parsed - loaded,
      render: rendered - parsed,
      locate: located - rendered,
      settle: end - located,
    }
  } finally {
    section.load = load
  }
}

async function measure(browser, pure) {
  const page = await browser.newPage({ viewport, reducedMotion: 'reduce', serviceWorkers: 'block' })
  const errors = []
  page.on('pageerror', (e) => errors.push(e.message))
  await page.route('**/*', (route) => {
    const url = route.request().url()
    if (url.startsWith(origin + '/') || /^(blob|data):/.test(url)) return route.continue()
    errors.push('Unexpected external resource')
    return route.abort()
  })
  try {
    await page.addInitScript(
      (prefs) => {
        if (window === window.top) localStorage.setItem('prefs', JSON.stringify(prefs))
      },
      { pure, flow },
    )
    await page.goto(origin)
    await page.getByRole('button', { name: '导入', exact: true }).click()
    await page.getByLabel('选择文件').setInputFiles(file)
    await page.locator('sl-chapter-paginator').waitFor()
    await page.locator('.reader-error').waitFor({ state: 'hidden' })
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Performance.enable')
    const read = async () => {
      const { metrics } = await cdp.send('Performance.getMetrics')
      return Object.fromEntries(metrics.map(({ name, value }) => [name, value * 1000]))
    }
    const samples = []
    for (let round = 0; round <= rounds; round++) {
      const before = await read()
      const timing = await page.evaluate(jump, 29)
      const ready = await read()
      // The same index is followed by the map either immediately or after the
      // scan has settled. Separate these paths so deferred work stays visible.
      const map = await page.evaluate(jump, 16)
      await page.evaluate(jump, 29)
      const visible = await read()
      await page.waitForTimeout(1500)
      const later = await read()
      const marks = await page.evaluate(() => {
        const { doc } = document.querySelector('sl-chapter-paginator').getContents()[0]
        return doc.defaultView.CSS.highlights.get('afterdot-study')?.size ?? 0
      })
      assert.equal(marks > 0, !pure, 'Expected the index to have hints only in assisted mode')
      const settledMap = await page.evaluate(jump, 16)
      await page.waitForTimeout(250)
      if (round > 0)
        samples.push({
          ...timing,
          layout: ready.LayoutDuration - before.LayoutDuration,
          styles: ready.RecalcStyleDuration - before.RecalcStyleDuration,
          after: later.TaskDuration - visible.TaskDuration,
          marks,
          immediateMap: map.total,
          settledMap: settledMap.total,
        })
    }
    assert.deepEqual(errors, [])
    const median = Object.fromEntries(
      Object.keys(samples[0]).map((key) => [
        key,
        Math.round(samples.map((s) => s[key]).sort((a, b) => a - b)[Math.floor(rounds / 2)]),
      ]),
    )
    console.log(pure ? 'pure' : 'assisted', median)
    return { median, samples }
  } finally {
    await page.close()
  }
}

const server = await preview({ preview: { host: '127.0.0.1', port: 4214, strictPort: true } })
let browser
try {
  browser = await chromium.launch({ executablePath: process.env.SLREADER_CHROMIUM })
  const assisted = await measure(browser, false)
  const pure = await measure(browser, true)
  const result = { viewport, flow, rounds, chromium: browser.version(), assisted, pure }
  await writeFile(
    resolve(destination, `chapters-${viewport.width}-${flow}.json`),
    JSON.stringify(result, null, 2),
  )
} finally {
  await browser?.close()
  await server.close()
}
