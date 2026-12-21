// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { highlightLayers } from '../selection/highlights'
import { englishFunctionWords } from './lib/function-words'
import { attachReadingTint, functionWordSpans, supportsReadingTint } from './tint'

class FakeHighlight {
  priority = 0
  readonly ranges: StaticRangeInit[] = []
  add(range: StaticRangeInit) {
    this.ranges.push(range)
  }
}

class FakeStaticRange {
  readonly startContainer: Node
  readonly startOffset: number
  readonly endContainer: Node
  readonly endOffset: number
  constructor(init: StaticRangeInit) {
    this.startContainer = init.startContainer
    this.startOffset = init.startOffset
    this.endContainer = init.endContainer
    this.endOffset = init.endOffset
  }
}

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
  if (document.defaultView) {
    Reflect.deleteProperty(document.defaultView, 'Highlight')
    Reflect.deleteProperty(document.defaultView, 'StaticRange')
    Reflect.deleteProperty(document.defaultView, 'CSS')
  }
})

it('matches unambiguous English closed-class words and excludes frequent polysemous words', () => {
  const sample = 'The work could run like back to can right well down up over in with because she was there.'
  const matched = functionWordSpans(sample, englishFunctionWords).map((s) =>
    sample.slice(s.start, s.end).toLowerCase(),
  )

  expect(matched).toEqual(['the', 'could', 'with', 'because', 'she', 'was'])
  for (const excluded of [
    'work',
    'run',
    'like',
    'back',
    'to',
    'can',
    'right',
    'well',
    'down',
    'up',
    'over',
    'in',
  ]) {
    expect(matched).not.toContain(excluded)
  }
})

it('enables reading tint capability for English and disables it for Japanese', () => {
  expect(supportsReadingTint('en')).toBe(true)
  expect(supportsReadingTint('ja')).toBe(false)
})

it('returns undefined when disabled, muted by pure mode, or targeting Japanese', () => {
  document.body.innerHTML = '<p>The wind was cold.</p>'
  expect(attachReadingTint(document, { pure: false, profile: 'en', readingTint: 'off' })).toBeUndefined()
  expect(attachReadingTint(document, { pure: true, profile: 'en', readingTint: 'pos-calm' })).toBeUndefined()
  expect(attachReadingTint(document, { pure: false, profile: 'ja', readingTint: 'pos-calm' })).toBeUndefined()
})

it('publishes non-DOM highlight ranges to pos-calm, skips rt/rp, and clears on dispose', () => {
  vi.useFakeTimers()
  const view = document.defaultView
  if (!view) throw new Error('missing view')
  const map = new Map<string, FakeHighlight>()
  Object.defineProperty(view, 'Highlight', { configurable: true, value: FakeHighlight })
  Object.defineProperty(view, 'StaticRange', { configurable: true, value: FakeStaticRange })
  Object.defineProperty(view, 'CSS', { configurable: true, value: { highlights: map } })

  document.body.innerHTML = '<p>The wind <rt>should</rt> remain quiet with her.</p>'
  const visible = document.createRange()
  visible.selectNodeContents(document.body)

  const layer = attachReadingTint(document, { pure: false, profile: 'en', readingTint: 'pos-calm' })
  expect(layer).toBeDefined()
  layer?.show(visible)
  vi.runAllTimers()

  const published = map.get(highlightLayers.posCalm.name)
  expect(published?.priority).toBe(-2)
  const highlighted = (published?.ranges ?? []).map((range) =>
    (range.startContainer.nodeValue ?? '').slice(range.startOffset, range.endOffset).toLowerCase(),
  )
  expect(highlighted).toEqual(['the', 'with', 'her'])
  expect(highlighted).not.toContain('should')

  layer?.dispose()
  expect(map.has(highlightLayers.posCalm.name)).toBe(false)
})
