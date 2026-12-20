// @vitest-environment jsdom
import { SectionProgress } from 'foliate-js/progress.js'
import { expect, it } from 'vitest'
import { pageState } from './pageState'

it('定位采用页面起点，并且进度和跳转使用同一页', () => {
  const sections = [{ size: 1000, id: 'a', cfi: 'x', load: () => '', unload: () => undefined }]
  const renderer = { pages: 10, scrolled: false, start: 0, end: 100, viewSize: 800 }
  const page = pageState(sections, new SectionProgress(sections, 1500, 1600), renderer)
  expect(page.position(0, 0, 1 / 8)).toMatchObject({ atStart: true, progress: 0 })
  expect(page.position(0, 7 / 8, 1 / 8)).toMatchObject({ atEnd: true, progress: 1 })
  for (let i = 1; i < 7; i++) {
    const location = page.jump(page.position(0, i / 8, 1 / 8).progress)
    if (typeof location.anchor !== 'function') throw new Error('missing page anchor')
    const anchor = location.anchor(document)
    expect(Number(anchor) * 7).toBeCloseTo(i)
  }
})
