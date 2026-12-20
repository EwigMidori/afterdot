// @vitest-environment jsdom
import { expect, test, vi } from 'vitest'
import type { Navigation } from './book'
import { mountReader, type ReaderLocation } from './reader'

// jsdom has no layout. Only substitute the renderer, keeping foliate's real
// CFI and progress helpers and SLReader's TXT chapter adapter.
vi.mock('foliate-js/paginator.js', () => {
  class Paginator extends HTMLElement {
    doc = document.implementation.createHTMLDocument()
    open() {}
    render() {
      this.dataset.layouts = String(Number(this.dataset.layouts ?? 0) + 1)
    }
    setStyles() {}
    async scrollToAnchor(range: Range) {
      this.dataset.pin = range.toString()
    }
    getContents() {
      return [{ doc: this.doc, index: 0 }]
    }
    firstSection() {
      return this.goTo({ index: 0 })
    }
    goTo({ index, anchor }: Navigation) {
      // Simulate the initial observer callback before the chapter load event.
      this.render()
      this.doc.body.textContent = 'Sample text'
      const location = typeof anchor === 'function' ? anchor(this.doc) : anchor
      const range = location instanceof Range ? location : this.doc.createRange()
      if (range.collapsed) range.selectNodeContents(this.doc.body.childNodes[0])
      this.dispatchEvent(new CustomEvent('load', { detail: { doc: this.doc } }))
      this.render()
      const fraction = typeof location === 'number' ? location : 0
      this.dispatchEvent(
        new CustomEvent('relocate', { detail: { range, index, fraction, reason: 'navigation' } }),
      )
    }
    destroy() {}
  }
  customElements.define('sl-test-paginator', Paginator)
  return { Paginator }
})

test('连续调节字号只更新最后一帧的正文样式，保留跳转后的原句并在关闭时取消待办帧', async () => {
  const host = document.createElement('div')
  const source = new Sample([], 'Book.txt')
  const frames = new Map<number, FrameRequestCallback>()
  const queue = vi.spyOn(window, 'requestAnimationFrame').mockImplementation((callback) => {
    frames.set(1, callback)
    return 1
  })
  const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation((id) => {
    frames.delete(id)
  })
  const style = {
    fontSize: 18,
    flow: 'paginated' as const,
    fontFamily: 'serif',
    lineHeight: 1.6,
    foreground: 'black',
    background: 'white',
  }
  const controller = new AbortController()
  const onDocument = vi.fn<(doc: Document) => void>()
  try {
    const reader = await mountReader(host, source, {
      style,
      onDocument,
      onLocation: vi.fn(),
      onError: vi.fn(),
      signal: controller.signal,
    })
    reader.goTo(0.25)
    reader.setStyle({ ...style, fontSize: 20 })
    reader.setStyle({ ...style, fontSize: 26, indent: 1, align: 'justify', paragraphGap: 0.4 })
    expect(queue).toHaveBeenCalledOnce()
    frames.get(1)?.(0)
    const renderer = host.firstElementChild
    expect(renderer?.getAttribute('data-pin')).toBe('Sample text')
    const sheet = onDocument.mock.lastCall?.[0].head.lastElementChild
    const css = sheet?.textContent
    expect(css).toContain('font-size: 26px')
    expect(css).toContain('text-indent: 1em')
    expect(css).toContain('text-align: justify')
    expect(css).toContain('margin-block: 0 0.4em')
    reader.setStyle({ ...style, fontFamily: '' })
    frames.get(1)?.(16)
    expect(sheet?.textContent).not.toMatch(/font-family|text-indent|text-align/)
    reader.setStyle({ ...style, fontSize: 17 })
    reader.destroy()
    expect(cancel).toHaveBeenCalledOnce()
    expect(frames.size).toBe(0)
  } finally {
    controller.abort()
    queue.mockRestore()
    cancel.mockRestore()
  }
})

class Sample extends File {
  async text() {
    return 'Chapter I\nSome text\nChapter V\nMore text'
  }
}

test('navigates by TOC and percentage, restores section CFI and releases the renderer on abort', async () => {
  const host = document.createElement('div')
  const source = new Sample([], 'Book.txt')
  const controller = new AbortController()
  const onDocument = vi.fn()
  const onLocation = vi.fn<(location: ReaderLocation) => void>()
  const options = {
    style: {
      fontSize: 18,
      flow: 'paginated' as const,
      fontFamily: 'serif',
      lineHeight: 1.7,
      background: 'white',
      foreground: 'black',
    },
    onDocument,
    onLocation,
    onError: vi.fn(),
    signal: controller.signal,
  }
  const first = await mountReader(host, source, options)
  expect(onDocument).toHaveBeenCalledOnce()
  expect(host.firstElementChild?.getAttribute('data-layouts')).toBe('1')
  first.goTo(0.25)
  expect(onLocation.mock.lastCall?.[0].progress).toBeCloseTo(0.25)
  first.goTo(first.toc[1].href)
  const saved = onLocation.mock.lastCall?.[0]
  expect(saved?.chapter).toBe('Chapter V')
  first.destroy()
  expect(host.childElementCount).toBe(0)
  const restored = await mountReader(host, source, { ...options, initialCfi: saved?.cfi })
  expect(onLocation.mock.lastCall?.[0]).toEqual(saved)
  restored.setStyle({ ...options.style, flow: 'scrolled' })
  expect(host.firstElementChild?.getAttribute('flow')).toBe('scrolled')
  controller.abort()
  expect(host.childElementCount).toBe(0)
  await expect(mountReader(host, source, options)).rejects.toMatchObject({ name: 'AbortError' })
})
