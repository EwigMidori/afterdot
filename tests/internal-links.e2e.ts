import { expect, type Page, test } from '@playwright/test'
import { strToU8, zipSync } from 'fflate'

function linkedBook() {
  const chapter = (content: string) =>
    strToU8(
      `<html xmlns="http://www.w3.org/1999/xhtml" xmlns:epub="http://www.idpf.org/2007/ops"><head><title>Journey</title></head><body>${content}</body></html>`,
    )
  const filler = '<p>The tide is turning.</p>'.repeat(55)
  return Buffer.from(
    zipSync({
      mimetype: strToU8('application/epub+zip'),
      'META-INF/container.xml': strToU8(
        '<container version="1.0" xmlns="urn:oasis:names:tc:opendocument:xmlns:container"><rootfiles><rootfile full-path="book.opf" media-type="application/oebps-package+xml"/></rootfiles></container>',
      ),
      'book.opf': strToU8(`<package xmlns="http://www.idpf.org/2007/opf" version="3.0" unique-identifier="id">
    <metadata xmlns:dc="http://purl.org/dc/elements/1.1/"><dc:identifier id="id">journey</dc:identifier><dc:title>Journey</dc:title></metadata>
    <manifest><item id="a" href="vol/part.xhtml" media-type="application/xhtml+xml"/>
    <item id="b" href="end%20of%20book.xhtml" media-type="application/xhtml+xml"/></manifest>
    <spine><itemref idref="a"/><itemref idref="b"/></spine></package>`),
      'vol/part.xhtml': chapter(`<h2>Home</h2><p><a id="start" href="#ferry"><em>To the ferry</em></a></p>
      <p><a id="end" href="../end%20of%20book.xhtml">Last page</a></p>
      <a href="https://example.org">Outside</a>${filler}
      <p><a id="ferry" href="../end%20of%20book.xhtml#%E5%B2%B8">Cross the river</a></p>`),
      'end of book.xhtml': chapter(`<h2 id="land">An island</h2>${filler}
      <p id="岸">A new shore<a id="note" epub:type="noteref" href="#fn1"><sup>1</sup></a></p>
      <aside id="fn1" hidden>At dusk.</aside>`),
    }),
  )
}

async function point(page: Page, id: string) {
  const chapter = page.frames().find((child) => child.url().startsWith('blob:'))
  if (!chapter) return
  try {
    return await chapter.evaluate((id) => {
      const node = document.getElementById(id)
      const frame = window.frameElement
      if (!node || !frame || document.fonts.status !== 'loaded') return
      const box = frame.getBoundingClientRect()
      const rect = node.getBoundingClientRect()
      const x = box.x + rect.x + rect.width / 2
      const y = box.y + rect.y + rect.height / 2
      if (x >= 0 && x < window.parent.innerWidth && y >= 0 && y < window.parent.innerHeight) return { x, y }
    }, id)
  } catch (error) {
    if (!chapter.isDetached()) throw error
  }
}

test('点击同章、跨章和带转义的链接后可逐次返回原文，脚注保持弹窗', async ({ page, hasTouch }) => {
  await page.addInitScript(
    (flow) => {
      if (window === window.top) localStorage.setItem('prefs', JSON.stringify({ flow, online: false }))
    },
    hasTouch ? 'paginated' : 'scrolled',
  )
  const button = (name: string) => page.getByRole('button', { name, exact: true })
  const tap = async (id: string) => {
    await expect.poll(() => point(page, id)).toBeDefined()
    const spot = await point(page, id)
    if (!spot) throw new Error('链接不可见')
    if (hasTouch) await page.touchscreen.tap(spot.x, spot.y)
    else await page.mouse.click(spot.x, spot.y)
  }
  await page.goto('/')
  await button('导入').click()
  await page
    .getByLabel('选择文件')
    .setInputFiles({ name: 'link.epub', mimeType: 'application/epub+zip', buffer: linkedBook() })
  await expect(page.locator('.book-surface > [flow]')).toBeVisible()
  await expect(page.locator('.reader-error')).toHaveCount(0)
  await tap('start')
  await tap('ferry')
  await tap('note')
  await expect(page.getByRole('dialog')).toContainText('At dusk.')
  await page.keyboard.press('Escape')
  await button('显示阅读菜单').click()
  await button('返回原处').click()
  await expect.poll(() => point(page, 'ferry')).toBeDefined()
  await page.keyboard.press('Escape')
  await tap('end')
  await expect.poll(() => point(page, 'land')).toBeDefined()
  await expect(page.locator('.annotation')).toHaveCount(0)
  await page.keyboard.press('Escape')
  await expect.poll(() => point(page, 'start')).toBeDefined()
  expect(await page.pageErrors()).toEqual([])
})
