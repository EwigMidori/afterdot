// @vitest-environment jsdom
import { expect, test } from 'vitest'
import { prepareChapter } from './epub'
import { svgReferences } from './illustrations'

function render(source: string) {
  return new DOMParser().parseFromString(prepareChapter(source), 'text/html')
}

test('keeps local EPUB content, including ruby and stylesheets', () => {
  const doc = render(`<html lang="ja"><head><link rel="stylesheet" href="blob:https://localhost/1"/></head>
    <body><p id="chapter-2"><ruby>東<rt>とう</rt></ruby>京</p><img src="blob:https://localhost/2"></body></html>`)
  expect(doc.querySelector('#chapter-2 rt')?.textContent).toBe('とう')
  expect(doc.querySelector('img')?.getAttribute('src')).toBe('blob:https://localhost/2')
  expect(doc.querySelector('link')?.getAttribute('href')).toBe('blob:https://localhost/1')
  expect(doc.head.firstElementChild?.getAttribute('charset')).toBe('utf-8')
})

test('removes active content and blocks remote resource loading before the first book style', () => {
  const doc = render(`<html>
    <head><base href="https://example.org/"><meta http-equiv="refresh" content="1">
      <link rel="stylesheet" href="https://example.org/font">
      <style>body{background-image:url(https://example.org/back.jpg)}</style>
    </head>
    <body onload="alert(1)"><script>bad()</script>
      <iframe srcdoc="bad"></iframe><img src="https://example.org/x" onerror="bad()">
      <a href="https://example.org">link</a>
    </body></html>`)
  expect(doc.querySelector('script,base,iframe,link,[href],[src],[onerror],[onload]')).toBeNull()
  expect(doc.querySelector('a')?.textContent).toBe('link')
  const policies = doc.querySelectorAll('meta[http-equiv]')
  expect(policies).toHaveLength(1)
  expect(policies[0]?.getAttribute('content')).toContain("default-src 'none'")
  expect(doc.querySelector('style')?.previousElementSibling).toBe(policies[0])
})

test('keeps embedded raster illustrations, rejects active image types and normalizes SVG 2 references', () => {
  const content = render(
    '<img id="photo" src="data:image/png;base64,AAAA"/><img id="other" src="data:image/svg+xml;base64,AAAA"/>',
  )
  expect(content.querySelector('#photo')?.getAttribute('src')).toBe('data:image/png;base64,AAAA')
  expect(content.querySelector('#other')?.hasAttribute('src')).toBe(false)
  const xml = '<svg xmlns="http://www.w3.org/2000/svg"><image href="page.jpg"/></svg>'
  const image = new DOMParser().parseFromString(svgReferences(xml), 'image/svg+xml').querySelector('image')
  expect(image?.getAttributeNS('http://www.w3.org/1999/xlink', 'href')).toBe('page.jpg')
  expect(image?.hasAttribute('href')).toBe(false)
})
