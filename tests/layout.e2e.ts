import { expect, test } from '@playwright/test'

test('悬浮导航保留可访问名称和触控面积，三页标题对齐并避开安全区', async ({ page }) => {
  await page.goto('/')
  const session = await page.context().newCDPSession(page)
  const insets = { top: 38, bottom: 34, left: 0, right: 0 }
  try {
    await session.send('Emulation.setSafeAreaInsetsOverride', { insets })
    await page.getByRole('button', { name: '跳过引导' }).click()
    const nav = page.getByRole('navigation', { name: '主导航' })
    await expect(nav).toHaveText('')
    const centers: number[] = []
    for (const name of ['书架', '复习', '设置']) {
      const button = nav.getByRole('button', { name, exact: true })
      await expect(button).toHaveAttribute('title', name)
      const target = await button.boundingBox()
      if (!target) throw new Error('主导航未显示')
      expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44)
      expect(target.y + target.height).toBeLessThanOrEqual(
        (await page.evaluate(() => innerHeight)) - insets.bottom,
      )
      await button.press('Enter')
      await expect(button).toHaveAttribute('aria-current', 'page')
      const title = await page.getByRole('heading', { name, exact: true }).boundingBox()
      if (!title) throw new Error('页面标题未显示')
      expect(title.y).toBeGreaterThanOrEqual(insets.top)
      centers.push(title.y + title.height / 2)
    }
    expect(Math.max(...centers) - Math.min(...centers)).toBeLessThan(1)
  } finally {
    await session.detach()
  }
})

test('书架布局的四个选项始终左对齐，只有选中的勾靠右', async ({ page }) => {
  await page.goto('/')
  await page.getByRole('button', { name: '跳过引导' }).click()
  const layout = page.getByRole('button', { name: '书架布局' })
  const dialog = page.getByRole('dialog', { name: '书架布局' })
  const rows = dialog.locator('button[aria-pressed]')
  const order = ['三列', '列表', '两列', '四列']
  for (const [index, name] of order.entries()) {
    await layout.click()
    await expect(dialog.locator('button[aria-pressed=true]')).toHaveText(name)
    await expect(rows).toHaveCount(4)
    const offsets = await rows.evaluateAll((buttons) =>
      buttons.map((button) => {
        const row = button.getBoundingClientRect()
        const [icon, check] = button.querySelectorAll('svg')
        const text = Array.from(button.childNodes).find((node) => node.nodeType === Node.TEXT_NODE)
        if (!text) throw new Error('布局选项缺少文字')
        const range = document.createRange()
        range.selectNodeContents(text)
        return {
          icon: icon.getBoundingClientRect().left - row.left,
          text: range.getBoundingClientRect().left - row.left,
          check: check ? row.right - check.getBoundingClientRect().right : null,
        }
      }),
    )
    expect(offsets.filter(({ check }) => check !== null)).toHaveLength(1)
    for (const item of offsets) {
      expect(item.icon).toBeLessThan(30)
      expect(item.icon).toBeCloseTo(offsets[0].icon, 0)
      expect(item.text).toBeCloseTo(offsets[0].text, 0)
      if (item.check !== null) expect(item.check).toBeLessThan(30)
    }
    await dialog.getByRole('button', { name: order[index + 1] ?? order[0] }).click()
    await expect(dialog).toHaveCount(0)
  }
})
