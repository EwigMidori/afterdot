import type { InlineMarks } from '../../language/lib/inline-marks'

interface Box {
  left: number
  top: number
  width: number
  height: number
}
export interface Label extends Box {
  size: number
  scale: number
}

function overlaps(a: Box, b: Box) {
  return (
    a.left < b.left + b.width &&
    b.left < a.left + a.width &&
    a.top < b.top + b.height &&
    b.top < a.top + a.height
  )
}

function createMeasure(doc: Document, clip: Box) {
  const styles = new Map<Element, { size: number; line: number }>()
  // One probe for the entire pass. Only accepted gloss targets need to keep a range.
  const range = doc.createRange()
  return (mark: StaticRangeInit) => {
    const parent = mark.startContainer.parentElement
    if (!parent?.isConnected || parent.closest('a,sup,sub,rt,pre,code')) return
    range.setStart(mark.startContainer, mark.startOffset)
    range.setEnd(mark.endContainer, mark.endOffset)
    const rects = range.getClientRects()
    const rect = rects[0]
    if (!rect || !overlaps(rect, clip)) return
    // Multiple inline nodes on the same line are fine. Never stretch a
    // group reading across a line or a column break.
    let right = rect.right
    for (const part of rects) {
      if (Math.abs(part.top - rect.top) > 1 || Math.abs(part.height - rect.height) > 1) return
      right = Math.max(right, part.right)
    }
    const width = right - rect.left
    if (width < 1) return
    let style = styles.get(parent)
    if (!style) {
      const css = doc.defaultView?.getComputedStyle(parent)
      if (css?.writingMode !== 'horizontal-tb' || css.visibility !== 'visible') return
      style = { size: Number.parseFloat(css.fontSize), line: Number.parseFloat(css.lineHeight) }
      styles.set(parent, style)
    }
    const { size, line } = style
    if (!Number.isFinite(line)) return
    return { range, left: rect.left, center: rect.top + rect.height / 2, width, size, line }
  }
}

function readingGroups(marks: InlineMarks, measure: ReturnType<typeof createMeasure>) {
  // Combine adjacent kanji on one line so 勉強 can share the width of both
  // glyphs. A wrap keeps the separate, source-verified readings intact.
  const groups = []
  let last:
    | { left: number; center: number; width: number; line: number; size: number; kana: string }
    | undefined
  for (const mark of marks.readings) {
    const base = measure(mark)
    if (!base) {
      last = undefined
      continue
    }
    if (
      mark.adjacent &&
      last &&
      last.size === base.size &&
      Math.abs(last.center - base.center) < 1 &&
      Math.abs(base.left - last.left - last.width) < 1
    ) {
      last.width = base.left + base.width - last.left
      last.kana += mark.kana
    } else {
      last = { ...base, kana: mark.kana }
      groups.push(last)
    }
  }
  return groups
}

// Work in iframe coordinates throughout. Wrapper and iframe travel together,
// so scrolling alone does not invalidate previously measured labels.
export function layout(doc: Document, clip: Box, marks: InlineMarks) {
  const occupied: Box[] = []
  for (const ruby of marks.native) {
    for (const note of ruby.querySelectorAll('rt')) {
      for (const rect of note.getClientRects()) if (overlaps(rect, clip)) occupied.push(rect)
    }
  }
  const measure = createMeasure(doc, clip)
  function reserve(box: Label) {
    if (
      box.left < clip.left - 1 ||
      box.left + box.width > clip.left + clip.width + 1 ||
      box.top < clip.top ||
      box.top + box.height > clip.top + clip.height ||
      occupied.some((other) => overlaps(other, box))
    )
      return
    occupied.push(box)
    return box
  }

  const readings = []
  for (const { size, center, width, left, line, kana } of readingGroups(marks, measure)) {
    const height = Math.floor(Math.min(size * 0.5, line - size - 0.5))
    if (height < 7) continue
    const natural = Array.from(kana).length * height
    const available = Math.min(natural, width + size * 0.45)
    const scale = available / natural
    if (scale < 0.55) continue
    const top = center - size / 2 - height - 0.5
    const box = reserve({
      left: left + (width - available) / 2,
      top,
      width: available,
      height,
      size: height,
      scale,
    })
    if (box) readings.push({ box, text: kana })
  }

  function gloss(mark: StaticRangeInit, viewport: Box) {
    const base = measure(mark)
    if (!base) return
    const { left, center, width, size, line, range } = base
    if (
      width < 9 ||
      line - size < 10 ||
      left < viewport.left - 1 ||
      left + width > viewport.left + viewport.width + 1 ||
      center - size / 2 < viewport.top
    )
      return
    const height = Math.min(13, Math.max(10, Math.floor(size * 0.55)), Math.floor(line - size))
    const top = marks.readings.length ? center + size / 2 : center + (line - height) / 2
    if (top + height > viewport.top + viewport.height) return
    const span = Math.min(7.5 * height, Math.max(width, height * 4.5))
    const x = Math.max(
      viewport.left,
      Math.min(viewport.left + viewport.width - span, left + (width - span) / 2),
    )
    const box = reserve({ left: x, top, width: span, height, size: height, scale: 1 })
    if (box) return { box, range: range.cloneRange() }
  }
  return { readings, gloss }
}
