// @vitest-environment jsdom
import { expect, it } from 'vitest'
import { indexText, paragraphContext, surroundingParagraphContext } from './content'
import { resolveRange } from './text'

function html(body: string) {
  const doc = document.implementation.createHTMLDocument('chapter')
  doc.body.innerHTML = body
  return doc
}

it('collects complete preceding (~280 chars) and trailing (~120 chars) paragraphs across short dialogue blocks', () => {
  const p1 =
    'Earlier that morning, Arthur had locked the brass key inside the oak cabinet in the hallway and warned everyone not to touch the drawer until dusk.'
  const p2 =
    'Margaret paced beside the window for ten minutes, staring at the rain streaking down the glass and rehearsing what she would say when he returned.'
  const target = '"Did you take it?"'
  const p4 = 'He hesitated at the threshold, shaking raindrops from his coat.'
  const p5 = 'Nobody spoke for a long moment while the hall clock chimed five times in the quiet corridor.'

  const doc = html(`
    <nav><p>Table of contents navigation noise</p></nav>
    <p>${p1}</p>
    <p>   </p>
    <aside><p>Footnote sidebar decoration</p></aside>
    <p>${p2}</p>
    <p aria-hidden="true">Decorative divider</p>
    <p id="target">${target}</p>
    <p hidden>Hidden text</p>
    <p>${p4}</p>
    <p>${p5}</p>
  `)
  const root = doc.getElementById('target')
  if (!root) throw new Error('missing target')
  const indexed = indexText(doc, root)
  const result = surroundingParagraphContext(doc, root, indexed.text, { start: 0, end: indexed.text.length })

  expect(result).toBe([p1, p2, target, p4, p5].join('\n\n'))
  expect(result).not.toContain('navigation noise')
  expect(result).not.toContain('Footnote sidebar')
  expect(result).not.toContain('Decorative divider')
  expect(result).not.toContain('Hidden text')

  // resolveRange on a word inside the short dialogue block carries the cross-paragraph context.
  const textNode = root.firstChild
  if (!textNode) throw new Error('missing text node')
  const range = doc.createRange()
  range.setStart(textNode, 14)
  range.setEnd(textNode, 16)
  const resolved = resolveRange(doc, 'en', range)
  expect(resolved?.lookup.text).toBe('it')
  expect(resolved?.lookup.sentence).toBe(target)
  expect(resolved?.lookup.paragraph).toBe([p1, p2, target, p4, p5].join('\n\n'))
})

it('handles chapter start and chapter end boundaries cleanly without duplicating nested blocks', () => {
  const first = 'Chapter opening line.'
  const second =
    'Second paragraph with enough detail to give trailing context after the opening sentence of the chapter.'
  const third = 'Third paragraph completes the trailing target cleanly.'

  const startDoc = html(
    `<section><p id="first">${first}</p><blockquote><p>${second}</p><p>${third}</p></blockquote></section>`,
  )
  const firstEl = startDoc.getElementById('first')
  if (!firstEl) throw new Error('missing first')
  const startCtx = surroundingParagraphContext(startDoc, firstEl, first, { start: 0, end: first.length })
  expect(startCtx).toBe([first, second, third].join('\n\n'))

  const endDoc = html(`<p>${second}</p><p id="last">The end.</p>`)
  const lastEl = endDoc.getElementById('last')
  if (!lastEl) throw new Error('missing last')
  const endCtx = surroundingParagraphContext(endDoc, lastEl, 'The end.', { start: 0, end: 8 })
  expect(endCtx).toBe(`${second}\n\nThe end.`)
})

it('preserves whole paragraphs up to 2200 chars, stops before overflowing neighbors, and slices oversized single paragraphs safely', () => {
  const hugeNeighbor = 'A'.repeat(2190)
  const nearPrev = 'Short lead-in sentence.'
  const target = '"Wait."'
  const doc = html(`<p>${hugeNeighbor}</p><p>${nearPrev}</p><p id="t">${target}</p>`)
  const root = doc.getElementById('t')
  if (!root) throw new Error('missing target')
  const ctx = surroundingParagraphContext(doc, root, target, { start: 0, end: target.length })
  // Includes nearPrev in full, and skips hugeNeighbor instead of cutting it in half.
  expect(ctx).toBe(`${nearPrev}\n\n${target}`)

  // Single paragraph exceeding 2200 chars falls back to paragraphContext without splitting surrogate pairs.
  const sentence = 'Target sentence.'
  const giant = `${'𠮷'.repeat(1200)}${sentence}${'𠮷'.repeat(1200)}`
  const giantDoc = html(`<p id="g">${giant}</p>`)
  const giantEl = giantDoc.getElementById('g')
  if (!giantEl) throw new Error('missing giant')
  const start = giant.indexOf(sentence)
  const sliced = surroundingParagraphContext(giantDoc, giantEl, giant, {
    start,
    end: start + sentence.length,
  })
  expect(sliced).toBeDefined()
  expect(sliced).toContain(sentence)
  expect(Array.from(sliced ?? '').length).toBeLessThanOrEqual(2200)
  expect(/[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/.test(sliced ?? '')).toBe(
    false,
  )
  expect(paragraphContext(giant, { start, end: start + sentence.length })).toBe(sliced)
})
