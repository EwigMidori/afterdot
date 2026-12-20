import { formatAozoraLine, readTextSource, stripRuby } from '../../engine/aozora'
import { isHeading } from '../../engine/text'
import type { Language } from '../../language/courses'
import { textLength } from './length'

export async function plainTextStats(file: File, profile: Language) {
  const { text, ruby, metadata } = await readTextSource(file)
  let length = 0
  let chapters = 0
  for (const [row] of text.matchAll(/[^\r\n]+/gu)) {
    const formatted = metadata ? formatAozoraLine(row) : undefined
    const line = formatted?.text ?? row.trim()
    if (formatted?.isHeading || isHeading(line)) chapters++
    else length += textLength(ruby ? stripRuby(line) : line, profile)
  }
  // The renderer can split a long chapter into multiple layout sections.
  return { length, chapters: Math.max(1, chapters) }
}
