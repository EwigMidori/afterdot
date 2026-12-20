import { expect, type Page, test } from '@playwright/test'
import { installSharedNative, nativeState, share } from './fixtures/sharedNative'

const morning = 'She opened a book. The morning was quiet.'
const evening = 'The lights came on in the evening.'
const japanese = '海の近くに住んでいます。'

function button(page: Page, name: string | RegExp) {
  return page.getByRole('button', { name, exact: typeof name === 'string' })
}

function book(page: Page, title: string) {
  return page.getByRole('heading', { name: title, exact: true })
}

function notice(page: Page) {
  return page.getByRole('status').filter({ hasText: /书架|文件待重试/ })
}

async function clean(page: Page) {
  await expect(page.getByRole('dialog', { name: /接收分享的书籍|Shared books/ })).toHaveCount(0)
  await expect.poll(async () => (await nativeState(page)).pending.length).toBe(0)
  await expect(page.getByRole('dialog', { name: /接收分享的书籍|Shared books/ })).toHaveCount(0)
  expect(await page.pageErrors()).toEqual([])
}

async function chapter(page: Page, text: string) {
  await expect(page.locator('.book-surface > *')).toBeVisible()
  await expect(page.locator('.reader-error')).toHaveCount(0)
  await expect.poll(() => page.frames().some((frame) => frame.url().startsWith('blob:'))).toBe(true)
  const frame = page.frames().find((frame) => frame.url().startsWith('blob:'))
  if (!frame) throw new Error('Missing chapter')
  await expect(frame.locator('body')).toContainText(text)
}

async function backToShelf(page: Page) {
  await button(page, '显示阅读菜单').click()
  await button(page, '返回书架').click()
}

async function switchShelf(page: Page, profile: RegExp) {
  await button(page, '切换语言').click()
  await page.getByRole('dialog', { name: '语言' }).getByRole('button', { name: profile }).click()
  await expect(page.getByRole('dialog', { name: '语言' })).toHaveCount(0)
  await expect(button(page, '切换语言')).toContainText(profile)
}

test('分享冷启动零点击自动上架，批量区分成功、重复和坏文件并持久化', async ({ page }) => {
  await installSharedNative(
    page,
    [
      { id: 'a', name: 'Morning.txt', body: morning },
      { id: 'b', name: 'Same.txt', body: morning },
      { id: 'c', name: 'Broken.epub', body: 'This is not an EPUB.' },
      { id: 'd', name: 'Unsupported.bin', body: '', invalid: true },
      { id: 'e', name: 'Evening.txt', body: evening },
    ],
    'en',
  )
  await page.goto('/')
  await expect(book(page, 'Morning')).toBeVisible()
  await expect(book(page, 'Evening')).toBeVisible()
  await expect(notice(page)).toContainText('已导入 2 本')
  await expect(notice(page)).toContainText('已跳过 1 本重复书籍')
  await expect(notice(page)).toContainText('2 个文件损坏或格式有误')
  await expect(book(page, 'Same')).toHaveCount(0)
  await expect(book(page, 'Broken')).toHaveCount(0)
  await expect(page.getByRole('dialog')).toHaveCount(0)
  await expect(button(page, '重试')).toHaveCount(0)
  await clean(page)
  await page.reload()
  await expect(book(page, 'Morning')).toHaveCount(1)
  await expect(book(page, 'Evening')).toHaveCount(1)
  await book(page, 'Morning').click()
  await chapter(page, morning)
  await clean(page)
})

test('首次分享启动等用户选择学习语言，再自动导入所选书架', async ({ page }) => {
  await installSharedNative(page, [{ id: 'a', name: 'Ocean.txt', body: japanese }])
  await page.goto('/')
  await expect(button(page, '跳过引导')).toBeVisible()
  expect((await nativeState(page)).reads).toHaveLength(0)
  await button(page, /^日语/).click()
  await button(page, '跳过引导').click()
  await expect(book(page, 'Ocean')).toBeVisible()
  await expect(notice(page)).toContainText('日语书架')
  await clean(page)
  await page.reload()
  await expect(book(page, 'Ocean')).toBeVisible()
  await switchShelf(page, /^英语/)
  await expect(book(page, 'Ocean')).toHaveCount(0)
  await switchShelf(page, /^日语/)
  await book(page, 'Ocean').click()
  await chapter(page, japanese)
  await clean(page)
})

test('首次选择开始阅读时，引导期间也自动处理待分享文件', async ({ page }) => {
  await installSharedNative(page, [{ id: 'a', name: 'Ocean.txt', body: japanese }])
  await page.goto('/')
  await button(page, /^日语/).click()
  await button(page, '开始阅读').click()
  await clean(page)
  // The share must complete even while the user is looking at the guide.
  const guide = page.locator('.reading-guide')
  await expect(guide).toBeVisible()
  await button(page, '跳过引导').click()
  await expect(guide).toHaveCount(0)
  await expect(book(page, 'Ocean')).toBeVisible()
})

test('暖启动阅读中收到多次事件，自动上架且保留当前阅读', async ({ page }) => {
  await installSharedNative(page, [{ id: 'a', name: 'Morning.txt', body: morning }], 'en')
  await page.goto('/')
  await book(page, 'Morning').click()
  await chapter(page, morning)
  await share(page, [{ id: 'b', name: 'Evening.txt', body: evening }])
  await share(page, [{ id: 'c', name: 'Night.txt', body: 'A quiet night beneath the stars.' }])
  await page.evaluate(() => window.dispatchEvent(new Event('shared-books')))
  await clean(page)
  await chapter(page, morning)
  await backToShelf(page)
  await expect(book(page, 'Evening')).toBeVisible()
  await expect(book(page, 'Night')).toBeVisible()
  await expect(book(page, 'Morning')).toHaveCount(1)
  await page.reload()
  await expect(book(page, 'Evening')).toHaveCount(1)
  await expect(book(page, 'Night')).toHaveCount(1)
  await clean(page)
})

test('正在接收时切换语言，文件留在初次识别的书架，新分享进入新书架', async ({ page }) => {
  await installSharedNative(page, [], 'en')
  await page.goto('/')
  await expect(button(page, '切换语言')).toBeVisible()
  await share(page, [{ id: 'a', name: 'Morning.txt', body: morning, hold: true }])
  await expect.poll(async () => (await nativeState(page)).reads).toEqual([{ id: 'a', profile: 'en' }])
  await switchShelf(page, /^日语/)
  await share(page, [{ id: 'b', name: 'Ocean.txt', body: japanese }])
  await page.evaluate(() => window.dispatchEvent(new Event('test-release-share')))
  await expect(book(page, 'Ocean')).toBeVisible()
  await expect(book(page, 'Morning')).toHaveCount(0)
  await clean(page)
  await switchShelf(page, /^英语/)
  await expect(book(page, 'Morning')).toBeVisible()
  await expect(book(page, 'Ocean')).toHaveCount(0)
  await page.reload()
  await expect(book(page, 'Morning')).toHaveCount(1)
  await book(page, 'Morning').click()
  await chapter(page, morning)
  await clean(page)
})

test('暂时读取失败保留文件并提供重试，其他分享照常自动上架', async ({ page }) => {
  await installSharedNative(
    page,
    [
      { id: 'a', name: 'Morning.txt', body: morning, failOnce: true },
      { id: 'b', name: 'Evening.txt', body: evening },
    ],
    'en',
  )
  await page.goto('/')
  await expect(book(page, 'Evening')).toBeVisible()
  await expect(book(page, 'Morning')).toHaveCount(0)
  await expect(notice(page)).toContainText('1 个文件待重试')
  await expect(page.getByRole('dialog')).toHaveCount(0)
  expect((await nativeState(page)).pending.map(({ id }) => id)).toEqual(['a'])
  await notice(page).getByRole('button', { name: '重试' }).click()
  await expect(book(page, 'Morning')).toBeVisible()
  await expect(notice(page)).toContainText('已导入 1 本')
  await clean(page)
  await page.reload()
  await expect(book(page, 'Morning')).toHaveCount(1)
  await expect(book(page, 'Evening')).toHaveCount(1)
})
