// Place the tour over the rendered page. Keep the book DOM and its CFIs intact.
export function positionGuide(root: HTMLElement, chapter: Document) {
  const frame = chapter.defaultView?.frameElement
  if (!frame) return
  const offset = frame.getBoundingClientRect()
  const width = root.clientWidth
  const height = root.clientHeight
  const place = (name: string, left: number, top: number, w: number, h: number) => {
    const target = root.querySelector<HTMLElement>(`.guide-${name}`)
    if (target)
      Object.assign(target.style, { left: `${left}px`, top: `${top}px`, width: `${w}px`, height: `${h}px` })
  }
  place('turn', width * 0.16, height * 0.55, width * 0.68, Math.min(80, height * 0.12))
  const candidates: DOMRect[] = []
  let example: DOMRect | undefined
  let remaining = 80
  for (const paragraph of chapter.querySelectorAll('p')) {
    const walker = chapter.createTreeWalker(paragraph, NodeFilter.SHOW_TEXT)
    const range = chapter.createRange()
    let node = walker.nextNode()
    while (node && candidates.length < 40 && remaining > 0) {
      if (!node.parentElement?.closest('rt,rp')) {
        const text = node.textContent ?? ''
        for (const match of text.matchAll(
          /[A-Za-z’'-]+|[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]{1,4}/gu,
        )) {
          if (--remaining <= 0) break
          range.setStart(node, match.index)
          range.setEnd(node, match.index + match[0].length)
          const rect = range.getBoundingClientRect()
          if (
            rect.left + offset.left >= 4 &&
            rect.right + offset.left < width - 4 &&
            rect.top + offset.top > 58 &&
            rect.bottom + offset.top < height * 0.55 &&
            rect.width > 4
          ) {
            candidates.push(rect)
            if (match[0] === 'tired' || match[0] === '無鉄砲') example = rect
          }
          if (candidates.length >= 40) break
        }
      }
      node = walker.nextNode()
    }
    if (candidates.length >= 12 || remaining <= 0) break
  }
  const focus = example ?? candidates.find((rect) => rect.width > 54 && rect.width < 146) ?? candidates[0]
  if (!focus) {
    for (const name of ['word', 'line', 'phrase']) place(name, width * 0.16, height * 0.25, width * 0.68, 56)
    return
  }
  const x = focus.left + offset.left
  const y = focus.top + offset.top
  place('word', x, y, focus.width, focus.height)
  const row = candidates.filter((rect) => Math.abs(rect.top - focus.top) < 5)
  const first = row[0] ?? focus
  const last = row.at(-1) ?? focus
  const start = first.left + offset.left
  place('line', start, y, last.right - first.left, focus.height)
  const end = row[Math.min(2, row.length - 1)] ?? focus
  place('phrase', start, y, end.right - first.left, focus.height)
}
