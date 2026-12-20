import { collapse, compare, parse } from 'foliate-js/epubcfi.js'

// A stored CFI describes the whole page at the time of capture. Its first
// character is the anchor when reflow changes the page boundaries.
export function currentBookmark<T extends { cfi: string }>(marks: T[], cfi: string) {
  if (!marks.length || !cfi) return
  const exact = marks.find((mark) => mark.cfi === cfi)
  if (exact) return exact
  const page = parse(cfi)
  const start = collapse(page)
  const end = collapse(page, true)
  for (const mark of marks) {
    try {
      const anchor = collapse(parse(mark.cfi))
      if (compare(start, anchor) <= 0 && compare(anchor, end) < 0) return mark
    } catch {}
  }
}
