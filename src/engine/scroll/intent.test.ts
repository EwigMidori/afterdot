import { expect, it } from 'vitest'
import { chapterPull, wheelIntent } from './intent'

it('仅在相应边缘垂直拖过阈值并松手才跨章，拖回可取消', () => {
  const origin = { screenX: 100, screenY: 400 }
  const edge = { prev: false, next: true }
  const pull = (screenY: number, screenX = 100) => chapterPull(origin, { screenX, screenY }, edge)
  expect(pull(395)).toBeUndefined()
  expect(pull(305, 200)).toBeUndefined()
  expect(pull(470)).toBeUndefined()
  expect(pull(336)).toMatchObject({ direction: 'next', ready: true })
  expect(pull(375)).toMatchObject({ direction: 'next', ready: false })
  edge.prev = true
  expect(pull(480)).toMatchObject({ direction: 'prev', ready: true })
})

it('滚到章末的惯性只滚动，新的连续滚轮意图只跨一章', () => {
  const wheel = wheelIntent()
  expect(wheel(0, 200, false)).toBe('scroll')
  expect(wheel(20, 180, true)).toBe('scroll')
  expect(wheel(250, 36, true)).toBe('scroll')
  expect(wheel(270, 40, true)).toBe('turn')
  expect(wheel(400, 120, true)).toBe('consume')
  expect(wheel(510, 120, false)).toBe('consume')
  expect(wheel(530, -110, true)).toBe('turn')
  expect(wheel(740, -120, false)).toBe('scroll')
  expect(wheel(840, -120, true)).toBe('turn')
})
