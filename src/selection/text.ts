import type { LevelIndex } from '../language/lib/resources'
import { languageProfile } from '../language/profile'
import { indexText, paragraphOf, selectedText, surroundingParagraphContext } from './content'

export interface Lookup {
  text: string
  sentence: string
  paragraph?: string
  selected?: boolean
  kind: 'word' | 'sentence' | 'selection'
}

const closing = /[.!?…。！？]["'”’」』）》）)\]]*$/u

export interface Target {
  lookup: Lookup
  ranges: Range[]
  range: Range
}

function pointAt(doc: Document, x: number, y: number) {
  const point = doc.caretPositionFromPoint?.(x, y)
  if (point) return { node: point.offsetNode, offset: point.offset }
  const caret = doc.caretRangeFromPoint?.(x, y)
  if (caret) return { node: caret.startContainer, offset: caret.startOffset }
}

function characterAt(index: ReturnType<typeof indexText>, caret: number, x: number, y: number) {
  // A browser returns the nearest insertion point, including for clicks well past a line.
  // Check both sides of that point against their glyph bounds before accepting a hit.
  let punctuation: number | undefined
  for (const start of [caret, caret - 1]) {
    const char = index.text[start]
    if (!char || /\s/u.test(char)) continue
    const [range] = index.ranges({ start, end: start + 1 })
    if (!range) continue
    for (const rect of range.getClientRects()) {
      const distance = Math.max(rect.left - x, rect.top - y, x - rect.right, y - rect.bottom)
      if (distance <= 0) return start
      if (distance <= 6 && closing.test(char)) punctuation = start
    }
  }
  return punctuation
}

export function resolveTap(
  doc: Document,
  language: string,
  x: number,
  y: number,
  double: boolean,
  levels?: LevelIndex,
): Target | null {
  const point = pointAt(doc, x, y)
  const root = point && paragraphOf(point.node)
  if (!point || !root) return null
  const index = indexText(doc, root)
  const fragment = index.fragments.find((part) => part.node === point.node)
  if (!fragment) return null
  const hit = characterAt(index, fragment.start + point.offset, x, y)
  if (hit === undefined) return null
  const profile = languageProfile(language)
  const span = profile.sentenceAt(index.text, hit)
  const sentence = index.text.slice(span.start, span.end)
  const tail = sentence.match(closing)?.[0]
  const quotedStop = /[!?][”’"']/u.test(index.text.slice(Math.max(0, hit - 1), hit + 2))
  const whole = double || quotedStop || Boolean(tail && hit >= span.end - tail.length)
  const target = whole ? span : profile.wordAt(index.text, hit, levels)
  if (!target) return null

  const text = index.text.slice(target.start, target.end)
  const paragraph = surroundingParagraphContext(doc, root, index.text, span)
  const ranges = index.ranges(target)
  const first = ranges[0]
  const last = ranges.at(-1)
  if (!first || !last) return null
  const range = first.cloneRange()
  range.setEnd(last.endContainer, last.endOffset)
  return {
    lookup: {
      text,
      sentence,
      ...(paragraph && paragraph !== sentence ? { paragraph } : {}),
      kind: whole ? 'sentence' : 'word',
    },
    ranges,
    range,
  }
}

export function resolveRange(
  doc: Document,
  language: string,
  range: Range,
  before = '',
  after = '',
): Target | null {
  const index = selectedText(range, doc)
  const local = index.text.trim()
  if (!local) return null
  const text = [before, local, after].filter(Boolean).join('\n')
  let sentence = text
  let paragraph: string | undefined
  const root = paragraphOf(range.startContainer)
  if (!before && !after && root?.contains(range.endContainer)) {
    const block = indexText(doc, root)
    const part = block.fragments.find((entry) => entry.node === range.startContainer)
    if (part) {
      const span = languageProfile(language).sentenceAt(block.text, part.start + range.startOffset)
      const context = block.text.slice(span.start, span.end)
      if (context.includes(text)) sentence = context
      paragraph = surroundingParagraphContext(doc, root, block.text, span)
    }
  }
  return {
    lookup: {
      text,
      sentence,
      kind: 'selection',
      ...(paragraph && paragraph !== sentence ? { paragraph } : {}),
    },
    range,
    ranges: index.ranges({ start: 0, end: index.text.length }),
  }
}

export function resolveDrag(doc: Document, language: string): Target | null {
  const selection = doc.getSelection()
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null
  return resolveRange(doc, language, selection.getRangeAt(0).cloneRange())
}
