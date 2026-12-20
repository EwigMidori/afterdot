import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import { existsSync } from 'node:fs'
import { basename, resolve } from 'node:path'
import { createServer } from 'vite'

const port = 4212
const base = 'http://127.0.0.1:' + port
const root = resolve('artifacts/.work/books')
const output = resolve('artifacts/.work/reader-bench')
const selected = process.argv.slice(2)
const epubs = ['11.epub', '1342.epub', '2600.epub']
const files = selected.length
  ? selected
  : process.env.BENCH_PROFILE
    ? epubs
    : [...epubs, '752.txt', '789.txt']
for (const name of files) {
  if (name !== basename(name) || !existsSync(resolve(root, name)))
    throw new Error('Missing book in ' + root + ': ' + name)
}
await mkdir(output, { recursive: true })
const server = await createServer({
  configFile: false,
  publicDir: false,
  server: { port, host: '127.0.0.1', strictPort: true, hmr: false, watch: null },
  cacheDir: resolve(output, 'vite-cache'),
  optimizeDeps: {
    noDiscovery: true,
    include: [
      'dompurify',
      'fflate',
      'foliate-js/epub.js',
      'foliate-js/epubcfi.js',
      'foliate-js/progress.js',
      'foliate-js/paginator.js',
      'foliate-js/vendor/zip.js',
      'zod',
    ],
  },
})
const viewport = process.env.BENCH_DESKTOP ? { width: 760, height: 740 } : { width: 390, height: 844 }
let browser
try {
  await server.listen()
  browser = await chromium.launch({ executablePath: process.env.SLREADER_CHROMIUM })
  const results = []
  for (const filename of files) {
    const page = await browser.newPage({ viewport })
    const errors = []
    const web = []
    page.on('pageerror', (e) => errors.push(e.message.slice(0, 200)))
    page.on('console', (msg) => {
      if (msg.type() === 'error' && errors.length < 10) errors.push(msg.text().slice(0, 160))
    })
    await page.route('**/*', async (route) => {
      const url = route.request().url()
      if (url.startsWith(base + '/') || url.startsWith('blob:') || url.startsWith('data:'))
        await route.continue()
      else {
        web.push(url.slice(0, 140))
        await route.abort()
      }
    })
    try {
      await page.goto(base + '/tools/bench/fixture.html')
      await page.waitForFunction(() => Boolean(window.bench), {}, { timeout: 6000 })
      await page.locator('input').setInputFiles(resolve(root, filename))
      if (process.env.BENCH_PROFILE) {
        const timing = await page.evaluate(async () => {
          const { profile } = await import('/tools/bench/profile.mjs')
          return profile(document.querySelector('input').files[0])
        })
        console.log(filename, timing)
        results.push({ filename, timing, errors, web })
        if (errors.length || web.length) process.exitCode = 1
        continue
      }
      const report = await page.evaluate(() => window.bench.initialize())
      const timings = {}
      const actions = ['first', 'middle', 'last', 'start', 'chapter']
      if (process.env.BENCH_DEEP)
        actions.push('next', 'nextAgain', 'previous', 'quarter', 'half', 'threeQuarter', 'inside')
      actions.push('reopen')
      for (const stage of actions) {
        timings[stage] = await page.evaluate((key) => window.bench.run(key), stage)
        if (process.env.BENCH_SHOTS)
          await page.screenshot({ path: resolve(output, filename + '-' + stage + '.png') })
      }
      const resumed = timings.reopen.cfi === (timings.inside ?? timings.chapter).cfi
      const backtrack = timings.next?.cfi === timings.previous?.cfi
      let audit
      if (process.env.BENCH_TOC) {
        const entries = await page.evaluate(() => window.bench.entries())
        const missing = [],
          moved = []
        for (const [idx, entry] of entries.entries()) {
          const state = await page.evaluate((key) => window.bench.run(key), idx)
          if (state.broken || (!state.text && !state.visibleImages)) missing.push(entry.label)
          if (state.heading !== entry.label || (state.href && state.href !== entry.href))
            moved.push([entry.label, state.heading, entry.href, state.href])
        }
        audit = { count: entries.length, missing, moved }
        console.log('TOC', filename, entries.length, JSON.stringify({ missing, moved }).slice(0, 1600))
        if (missing.length || moved.length) process.exitCode = 1
        await page.evaluate(() => window.bench.run('reopen'))
      }
      const check = await page.evaluate(() => window.bench.finish())
      if (
        !resumed ||
        !backtrack ||
        !check.restored ||
        check.errors.length ||
        errors.length ||
        web.length ||
        Object.values(timings).some((t) => t.broken || (!t.text && !t.visibleImages))
      )
        process.exitCode = 1
      const result = { filename, viewport, report, timings, check, errors, web, resumed, backtrack, audit }
      console.log(
        filename,
        report,
        Object.fromEntries(
          Object.entries(timings).map(([key, { elapsed, heading }]) => [key, [elapsed, heading]]),
        ),
        check,
        errors.slice(0, 2),
        web.length,
      )
      results.push(result)
    } catch (error) {
      console.error(filename, error, errors)
      process.exitCode = 1
    } finally {
      await page.close()
    }
  }
  await writeFile(resolve(output, 'latest.json'), JSON.stringify(results, null, 2))
} finally {
  await browser?.close()
  await server.close()
}
