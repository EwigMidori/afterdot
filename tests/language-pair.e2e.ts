import { expect, type Page, test } from '@playwright/test'

const original = '金曜日、祖母が私に、海を持ってきてほしいと言った。'
const chinese = '星期五，奶奶让我把大海带给她。'
const english = 'On Friday my grandmother asked me to bring her the sea.'

function button(page: Page, name: string | RegExp) {
  return page.getByRole('button', { name, exact: typeof name === 'string' })
}

async function section(page: Page) {
  await expect(page.locator('.book-surface > *')).toBeVisible()
  await expect(page.locator('.reader-error')).toHaveCount(0)
  await expect.poll(() => page.frames().some((frame) => frame.url().startsWith('blob:'))).toBe(true)
  const frame = page.frames().find((frame) => frame.url().startsWith('blob:'))
  if (!frame) throw new Error('Missing book chapter')
  await frame.evaluate(() => document.fonts.ready.then(() => undefined))
  return frame
}

async function lookup(page: Page, hasTouch: boolean, sentence = false, source = original, term = '祖母') {
  const frame = await section(page)
  await expect(frame.locator('body')).toContainText(source)
  const box = await (await frame.frameElement()).boundingBox()
  if (!box) throw new Error('Missing book chapter bounds')
  const point = await frame
    .locator('p', { hasText: source })
    .first()
    .evaluate((paragraph, term) => {
      const walker = document.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
      for (let node = walker.nextNode(); node; node = walker.nextNode()) {
        const offset = node.textContent?.indexOf(term) ?? -1
        if (offset < 0) continue
        const range = document.createRange()
        range.setStart(node, offset)
        range.setEnd(node, offset + term.length)
        const rect = range.getClientRects()[0]
        return { x: rect.left + rect.width / 4, y: rect.top + rect.height / 2 }
      }
      throw new Error(`Missing the word ${term} in the chapter`)
    }, term)
  const x = box.x + point.x
  const y = box.y + point.y
  if (hasTouch) {
    await page.touchscreen.tap(x, y)
    if (sentence) await page.touchscreen.tap(x, y)
  } else if (sentence) await page.mouse.dblclick(x, y)
  else await page.mouse.click(x, y)
}

async function englishUi(page: Page) {
  const warnings = await page.evaluate(() => {
    const allowed = /九時の海|坊っちゃん|夏目漱石|祖母|日本語|简体中文/g
    const messages = new Set<string>()
    for (const item of document.querySelectorAll(
      'button, h1, h2, legend, summary, label, nav, [role="status"], [role="alert"], [aria-label], [placeholder]',
    )) {
      // Book covers, original text, and dictionary options may contain Japanese.
      if (
        item.closest('[inert], [aria-hidden="true"], .volume-open, .senses, .expression-chip') ||
        !item.getClientRects().length
      )
        continue
      if (getComputedStyle(item).visibility === 'hidden') continue
      const text = item.matches('button, h1, h2, legend, summary, label, [role="status"], [role="alert"]')
        ? item.textContent
        : null
      for (const value of [
        text,
        item.getAttribute('aria-label'),
        item.getAttribute('title'),
        item.getAttribute('aria-description'),
        item.getAttribute('placeholder'),
      ]) {
        if (value && /\p{Script=Han}/u.test(value.replace(allowed, ''))) messages.add(value.trim())
      }
    }
    return [...messages]
  })
  expect.soft(warnings, 'Untranslated visible interface controls').toEqual([])
}

async function navigate(page: Page, name: string | RegExp) {
  await page
    .getByRole('navigation', { name: /^(主导航|Main navigation)$/ })
    .getByRole('button', { name })
    .click()
}

async function blockExternal(page: Page, baseURL: string | undefined) {
  if (!baseURL) throw new Error('Missing Playwright baseURL')
  const origin = new URL(baseURL).origin
  const external: string[] = []
  await page.context().route('**/*', (route) => {
    const url = route.request().url()
    if (new URL(url).origin === origin || /^(blob|data):/.test(url)) return route.continue()
    external.push(url)
    return route.abort()
  })
  return external
}

test('an imported Japanese sentence uses the selected offline dictionary and keeps its book across language changes', async ({
  page,
  hasTouch,
  baseURL,
}) => {
  const external = await blockExternal(page, baseURL)
  const dictionaryRequests: string[] = []
  page.on('response', (response) => {
    if (response.ok() && /\/dicts\/(?:ja|ja-en)\/(?:bounds|\d+)\.dat$/.test(response.url()))
      dictionaryRequests.push(response.url())
  })
  await page.goto('/')
  await button(page, 'English').click()
  await expect(page.getByRole('heading', { name: 'Choose your languages' })).toBeVisible()
  await englishUi(page)
  await button(page, 'Skip guide').click()
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible()
  await button(page, 'Import').click()
  await englishUi(page)
  const source = '白い猫が庭で寝ている。'
  await page.getByLabel('Choose file').setInputFiles({
    name: 'Garden.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from(source),
  })
  await lookup(page, hasTouch, false, source, '猫')
  const lookupPanel = page.getByRole('complementary', { name: 'Lookup results' })
  await expect(lookupPanel.locator('p').first()).toHaveText(/\bcat\b/i)
  await expect.poll(() => dictionaryRequests.some((url) => /\/dicts\/ja-en\/\d+\.dat$/.test(url))).toBe(true)
  await button(page, 'Close lookup').click()
  await button(page, 'Show reading menu').click()
  await button(page, 'Back to library').click()
  await navigate(page, 'Settings')
  await button(page, 'Languages').click()
  await englishUi(page)
  await button(page, '简体中文').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'zh-Hans')
  await expect(page.getByRole('heading', { name: '书架' })).toBeVisible()
  await page.getByRole('heading', { name: 'Garden' }).click()
  await lookup(page, hasTouch, false, source, '猫')
  await expect(page.getByRole('complementary', { name: '查询结果' }).locator('p').first()).toHaveText('猫')
  await expect.poll(() => dictionaryRequests.some((url) => /\/dicts\/ja\/\d+\.dat$/.test(url))).toBe(true)
  expect(external).toEqual([])
  expect(await page.pageErrors()).toEqual([])
})

test('offline Japanese learning keeps Chinese and English cards, speech, and reviews across backup restore', async ({
  page,
  hasTouch,
  browser,
  viewport,
  isMobile,
  baseURL,
}) => {
  test.setTimeout(90_000)
  const external = await blockExternal(page, baseURL)
  await page.addInitScript(() => {
    if (window !== window.top) return
    Object.defineProperty(window.speechSynthesis, 'speak', {
      value: (utterance: SpeechSynthesisUtterance) => {
        document.documentElement.dataset.spoken = JSON.stringify({
          text: utterance.text,
          lang: utterance.lang,
        })
      },
    })
  })
  await page.goto('/')
  await button(page, /^日语/).click()
  await button(page, '跳过引导').click()
  await page.getByRole('heading', { name: '九時の海' }).click()
  await lookup(page, hasTouch)
  const chineseLookup = page.getByRole('complementary', { name: '查询结果' })
  await expect(chineseLookup).toContainText('奶奶')
  await button(page, '收藏 祖母').click()
  await expect(button(page, '已收藏 祖母')).toBeDisabled()
  await button(page, '关闭查询').click()
  await lookup(page, hasTouch, true)
  await expect(chineseLookup).toContainText(chinese)
  await button(page, '关闭查询').click()
  await button(page, '显示阅读菜单').click()
  await button(page, '返回书架').click()
  await navigate(page, '复习')
  await button(page, '显示释义').click()
  await expect(page.locator('.learn-answer')).toContainText('奶奶')
  await button(page, /^良好/).click()
  await expect(page.getByText('本轮复习完成')).toBeVisible()
  await navigate(page, '设置')
  await button(page, '语言').click()
  await button(page, 'English').click()
  await expect(page.locator('html')).toHaveAttribute('lang', 'en')
  await expect(page.getByRole('heading', { name: 'Library' })).toBeVisible()
  await englishUi(page)
  await navigate(page, 'Review')
  await expect(page.getByText('No words due for review')).toBeVisible()
  await navigate(page, 'Bookshelf')
  await page.getByRole('heading', { name: '九時の海' }).click()
  await lookup(page, hasTouch)
  const englishLookup = page.getByRole('complementary', { name: 'Lookup results' })
  await expect(englishLookup).toContainText(/grandmother/i)
  await expect(englishLookup).not.toContainText('奶奶')
  await englishUi(page)
  await button(page, 'Read aloud').click()
  await expect(page.locator('html')).toHaveAttribute(
    'data-spoken',
    JSON.stringify({ text: '祖母', lang: 'ja-JP' }),
  )
  await button(page, 'Save 祖母').click()
  await expect(button(page, 'Saved 祖母')).toBeDisabled()
  await button(page, 'Close lookup').click()
  await lookup(page, hasTouch, true)
  await expect(englishLookup).toContainText(english)
  await expect(englishLookup).not.toContainText(chinese)
  await button(page, 'Grammar').click()
  await expect(englishLookup).toContainText('want someone to bring it here')
  await englishUi(page)
  await button(page, 'Close lookup').click()
  await button(page, 'Show reading menu').click()
  await englishUi(page)
  await button(page, 'Back to library').click()
  await navigate(page, 'Review')
  await expect(page.locator('.learn-context')).toContainText(original)
  await button(page, 'Show definition').click()
  await expect(page.locator('.learn-answer')).toContainText(/grandmother/i)
  await englishUi(page)
  await button(page, /^Good/).click()
  await expect(page.getByText('Review complete')).toBeVisible()
  await navigate(page, 'Settings')
  await englishUi(page)
  await button(page, 'Backup & restore').click()
  await englishUi(page)
  const downloading = page.waitForEvent('download')
  await button(page, 'Export full backup').click()
  const backup = await downloading
  const archive = await backup.path()
  expect(backup.suggestedFilename()).toMatch(/\.zip$/)

  const context = await browser.newContext({ viewport, hasTouch, isMobile, locale: 'zh-CN', baseURL })
  try {
    const restored = await context.newPage()
    const restoredExternal = await blockExternal(restored, baseURL)
    await restored.goto('/')
    await button(restored, 'English').click()
    await button(restored, 'Skip guide').click()
    await navigate(restored, 'Settings')
    await button(restored, 'Backup & restore').click()
    await restored.getByLabel('Choose backup file').setInputFiles(archive)
    await expect(button(restored, 'Continue')).toBeVisible()
    await englishUi(restored)
    await button(restored, 'Continue').click()
    await englishUi(restored)
    await button(restored, 'Replace').click()
    await expect(restored.getByRole('heading', { name: 'Library' })).toBeVisible()
    await navigate(restored, 'Review')
    await expect(restored.getByText('Review complete')).toBeVisible()
    await button(restored, 'Vocabulary').click()
    await button(restored, /祖母.*grandmother/i).click()
    await expect(restored.locator('.learn-context')).toContainText(original)
    await expect(restored.getByText('Review history · 1')).toBeVisible()
    await navigate(restored, 'Settings')
    await button(restored, 'Languages').click()
    await button(restored, '简体中文').click()
    await expect(restored.locator('html')).toHaveAttribute('lang', 'zh-Hans')
    await navigate(restored, '复习')
    await expect(restored.getByText('本轮复习完成')).toBeVisible()
    await button(restored, '词库').click()
    await expect(button(restored, /祖母.*grandmother/i)).toHaveCount(0)
    await button(restored, /祖母.*奶奶/).click()
    await expect(restored.locator('.learn-context')).toContainText(original)
    await expect(restored.getByText('复习记录 · 1')).toBeVisible()
    expect(restoredExternal).toEqual([])
    expect(await restored.pageErrors()).toEqual([])
  } finally {
    await context.close()
  }
  expect(external).toEqual([])
  expect(await page.pageErrors()).toEqual([])
})

test('整句和单词分别收藏并复习，句卡正反面和词库只显示一次原句', async ({ page, hasTouch, baseURL }) => {
  const external = await blockExternal(page, baseURL)
  await page.goto('/')
  await button(page, /^日语/).click()
  await button(page, '跳过引导').click()
  await page.getByRole('heading', { name: '九時の海' }).click()
  await lookup(page, hasTouch, true)
  const result = page.getByRole('complementary', { name: '查询结果' })
  await expect(result).toContainText(chinese)
  await result.getByRole('button', { name: '收藏句子', exact: true }).click()
  await expect(result.getByRole('button', { name: '已收藏', exact: true })).toBeDisabled()
  await result.getByRole('button', { name: '收藏 祖母', exact: true }).click()
  await expect(result.getByRole('button', { name: '已收藏 祖母', exact: true })).toBeDisabled()
  await button(page, '关闭查询').click()
  await lookup(page, hasTouch, true)
  await expect(result.getByRole('button', { name: '已收藏', exact: true })).toBeDisabled()
  await button(page, '关闭查询').click()
  await button(page, '显示阅读菜单').click()
  await button(page, '返回书架').click()
  await navigate(page, '复习')

  const card = page.locator('.learn-recall:not([inert])')
  await expect(card.getByText(original, { exact: true })).toHaveCount(1)
  await expect(card.getByText(chinese, { exact: true })).toHaveCount(0)
  await card.getByRole('button', { name: '显示译文' }).click()
  await expect(card.getByText(original, { exact: true })).toHaveCount(1)
  await expect(card.getByText(chinese, { exact: true })).toHaveCount(1)
  await card.getByRole('button', { name: /^良好/ }).click()

  await card.getByRole('button', { name: '显示释义' }).click()
  await expect(card.locator('.learn-answer')).toContainText('奶奶')
  await card.getByRole('button', { name: /^良好/ }).click()
  await expect(page.getByText('本轮复习完成')).toBeVisible()
  await page.reload()
  await navigate(page, '复习')
  await expect(page.getByText('本轮复习完成')).toBeVisible()
  await button(page, '词库').click()
  const sentence = button(page, `${original} ${chinese}`)
  await expect(sentence).toBeVisible()
  await expect(button(page, /^祖母\s+奶奶/)).toHaveCount(1)
  await sentence.click()
  const row = page.locator('.learn-row').filter({ has: sentence })
  await expect(row.getByText(original, { exact: true })).toHaveCount(1)
  await expect(row.getByRole('textbox', { name: '译文' })).toHaveValue(chinese)
  await expect(row.getByText('复习记录 · 1')).toBeVisible()
  expect(external).toEqual([])
  expect(await page.pageErrors()).toEqual([])
})
