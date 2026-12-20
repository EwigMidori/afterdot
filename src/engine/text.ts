import * as CFI from 'foliate-js/epubcfi.js'
import { formatAozoraLine, readTextSource, renderTextLine, rubyBoundary } from './aozora'
import type { ContentsEntry, ReaderBook, Section } from './book'
import { resolveSectionCFI } from './sectionCfi'

// Bound the amount of text laid out by one iframe while keeping paragraphs intact.
const SECTION_TARGET = 48_000
// A few thousand characters with attached ruby already span many screenfuls.
const RUBY_SECTION_TARGET = 8_000
const ENGLISH_HEADING =
  /^(?:chapter|part|book)\s+(?:\d+|[ivxlcdm]+|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve)(?:[\s.:—-].*)?$/iu
const CJK_HEADING = /^第\s*[0-9０-９零〇一二三四五六七八九十百千万两兩]+\s*[章節节回卷部話话編篇幕]/u

export function isHeading(line: string) {
  return line.length <= 100 && (ENGLISH_HEADING.test(line) || CJK_HEADING.test(line))
}

// Some sites export a whole chapter as one line. Bound its render cost while
// leaving every code point intact, including a ruby span at the split.
function* chunks(line: string, target: number, ruby: boolean) {
  let from = 0
  while (line.length - from > target) {
    let end = from + target
    const tail = line.slice(end - 480, end)
    const cut = Math.max(...['。', '！', '？', ' '].map((token) => tail.lastIndexOf(token)))
    if (cut >= 0) end -= tail.length - cut - 1
    if (ruby) end = rubyBoundary(line, end)
    const unit = line.charCodeAt(end)
    if (unit >= 0xdc00 && unit <= 0xdfff) end--
    yield line.slice(from, end)
    from = end
  }
  yield line.slice(from)
}

interface Line {
  text: string
  heading: boolean
}
function paragraph(line: Line, ruby: boolean) {
  const tag = line.heading ? 'h2' : 'p'
  return `<${tag}>${renderTextLine(line.text, ruby)}</${tag}>`
}

function makeSection(index: number, lines: Line[], size: number, ruby: boolean): Section {
  let url: string | undefined
  return {
    id: `text-${index}`,
    cfi: CFI.fake.fromIndex(index),
    size,
    load() {
      if (!url) {
        const doc = new Blob(
          [
            ruby
              ? '<!doctype html><html lang="ja"><meta charset="utf-8">'
              : '<!doctype html><meta charset="utf-8">',
            `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'; font-src 'self' blob: data:">`,
            '<body>',
            ...lines.map((line) => paragraph(line, ruby)),
            '</body>',
          ],
          { type: 'text/html;charset=utf-8' },
        )
        url = URL.createObjectURL(doc)
      }
      return url
    },
    unload() {
      if (url) URL.revokeObjectURL(url)
      url = undefined
    },
  }
}

export async function readTextBook(source: File): Promise<ReaderBook> {
  const { text, ruby, metadata } = await readTextSource(source)
  const target = ruby ? RUBY_SECTION_TARGET : SECTION_TARGET
  const sections: Section[] = []
  const toc: ContentsEntry[] = []
  let lines: Line[] = []
  let size = 0
  let label = '正文'
  let part = 1

  function flush() {
    const section = makeSection(sections.length, lines, size, ruby)
    sections.push(section)
    if (part === 1 || !metadata)
      toc.push({ label: part === 1 ? label : `${label} · ${part}`, href: section.id })
    lines = []
    size = 0
    part++
  }

  for (const [row] of text.matchAll(/[^\r\n]+/gu)) {
    const formatted = metadata ? formatAozoraLine(row) : undefined
    const line = formatted?.text ?? row.trim()
    if (!line) continue
    const heading = formatted?.isHeading || isHeading(line)
    if (heading) {
      if (lines.length) flush()
      label = formatted?.isHeading && /^[零〇一二三四五六七八九十百千万]+$/u.test(line) ? `第${line}章` : line
      part = 1
    }
    for (const piece of chunks(line, target, ruby)) {
      if (lines.length && size + piece.length > target && !(lines.length === 1 && lines[0].heading)) flush()
      lines.push({ text: piece, heading })
      size += piece.length
    }
  }
  if (lines.length) flush()
  if (!sections.length) throw new Error('文本为空，请选择包含正文的文件。')

  return {
    metadata,
    sections,
    toc,
    resolveHref(href) {
      const index = Number(href.slice(5))
      return sections[index]?.id === href ? { index } : null
    },
    resolveCFI: resolveSectionCFI,
    splitTOCHref: (href) => [href],
    getTOCFragment: () => null,
    destroy: () =>
      sections.forEach((section) => {
        section.unload()
      }),
  }
}
