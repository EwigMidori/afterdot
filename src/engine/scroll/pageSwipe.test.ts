import { expect, it } from 'vitest'
import { pageImpulse } from './pageSwipe'

it('左右两向均可通过短快滑或慢拖翻一页', () => {
  for (const direction of [-1, 1]) {
    expect(pageImpulse(direction * 25, 5, 60, 350)).toBe(direction)
    expect(pageImpulse(direction * 56, 8, 640, 350)).toBe(direction)
    expect(pageImpulse(direction * 80, 8, 730, 840)).toBe(direction)
    expect(pageImpulse(direction * 270, 100, 118, 350)).toBe(direction)
  }
})

it('阻止轻触抖动、短慢拖及偏竖向甩动触发翻页', () => {
  expect(pageImpulse(20, 1, 0, 354)).toBe(0)
  expect(pageImpulse(-35, 3, 150, 354)).toBe(0)
  expect(pageImpulse(-90, 100, 75, 354)).toBe(0)
  expect(pageImpulse(0, 0, 10, 354)).toBe(0)
})
