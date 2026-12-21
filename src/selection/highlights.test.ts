// @vitest-environment jsdom
import { afterEach, expect, it } from 'vitest'
import {
  addStyles,
  clearHighlightLayer,
  highlightLayers,
  publishHighlight,
  setHighlightLayer,
} from './highlights'

class FakeHighlight {
  priority = 0
  readonly ranges: AbstractRange[] = []
  add(range: AbstractRange) {
    this.ranges.push(range)
  }
}

function installHighlights(doc: Document) {
  const view = doc.defaultView
  if (!view) throw new Error('missing view')
  const map = new Map<string, FakeHighlight>()
  Object.defineProperty(view, 'Highlight', { configurable: true, value: FakeHighlight })
  Object.defineProperty(view, 'CSS', { configurable: true, value: { highlights: map } })
  return map
}

function clearHighlightsEnv(doc: Document) {
  const view = doc.defaultView
  if (!view) return
  Reflect.deleteProperty(view, 'Highlight')
  Reflect.deleteProperty(view, 'CSS')
}

afterEach(() => {
  document.body.innerHTML = ''
  document.head.innerHTML = ''
  clearHighlightsEnv(document)
})

it('maintains ordered layer priorities and cleans up deterministically without clobbering newer layers', () => {
  const map = installHighlights(document)
  document.body.innerHTML = '<p>Hello world</p>'
  const text = document.body.firstChild?.firstChild
  if (!text) throw new Error('missing text node')
  const first = document.createRange()
  first.setStart(text, 0)
  first.setEnd(text, 5)
  const second = document.createRange()
  second.setStart(text, 6)
  second.setEnd(text, 11)

  expect(highlightLayers.lookup.priority).toBeGreaterThan(highlightLayers.skeletonTrunk.priority)
  expect(highlightLayers.skeletonTrunk.priority).toBeGreaterThan(highlightLayers.study.priority)
  expect(highlightLayers.study.priority).toBeGreaterThan(highlightLayers.posCalm.priority)

  const disposeOld = setHighlightLayer(document, highlightLayers.posCalm, [first])
  expect(map.get(highlightLayers.posCalm.name)?.priority).toBe(-2)

  const nextMark = new FakeHighlight()
  nextMark.add(second)
  const disposeNew = publishHighlight(document, highlightLayers.posCalm, nextMark as unknown as Highlight)

  // Stale disposer must leave the newer published layer intact.
  disposeOld()
  expect(map.get(highlightLayers.posCalm.name)).toBe(nextMark)

  disposeNew()
  expect(map.has(highlightLayers.posCalm.name)).toBe(false)

  setHighlightLayer(document, highlightLayers.study, [first])
  clearHighlightLayer(document, highlightLayers.study.name)
  expect(map.has(highlightLayers.study.name)).toBe(false)
})

it('degrades to no-ops when CSS.highlights is unavailable', () => {
  clearHighlightsEnv(document)
  document.body.innerHTML = '<p>Safe fallback</p>'
  const range = document.createRange()
  range.selectNodeContents(document.body)

  const dispose = setHighlightLayer(document, highlightLayers.posCalm, [range])
  expect(() => dispose()).not.toThrow()
  expect(() => clearHighlightLayer(document, highlightLayers.posCalm.name)).not.toThrow()
})

it('injects orthogonal highlight styles for passive tint, study hints, projections and lookup', () => {
  const remove = addStyles(document)
  const css = document.head.querySelector('style')?.textContent ?? ''

  expect(css).toContain(`::highlight(${highlightLayers.posCalm.name}) { color:`)
  expect(css).toContain(`::highlight(${highlightLayers.beeline0.name}) { color:`)
  expect(css).toContain(`::highlight(${highlightLayers.beeline3.name}) { color:`)
  expect(css).toContain(`::highlight(${highlightLayers.study.name})`)
  expect(css).toContain(`::highlight(${highlightLayers.skeletonTrunk.name})`)
  expect(css).toContain(`::highlight(${highlightLayers.lookup.name})`)
  expect(css).toContain('background-color:')

  remove()
  expect(document.head.querySelector('style')).toBeNull()
})
