import type { ContentsEntry } from '../../engine/book'

export interface ChapterRow {
  key: string
  label: string
  href: string
  depth: number
  entry: ContentsEntry
  expanded?: boolean
  context?: string
}

export function chapterRows(
  outline: ContentsEntry[],
  title: string,
  collapsed: ReadonlySet<ContentsEntry>,
  query: string,
) {
  const rows: ChapterRow[] = []
  const match = query.trim().toLowerCase()
  const path: string[] = []
  const visit = (items: ContentsEntry[], prefix: string) => {
    for (const [i, entry] of items.entries()) {
      const { href, subitems } = entry
      const label = entry.label === '正文' ? title : entry.label
      // A fixed source path distinguishes untargeted groups with identical
      // titles even as sibling branches collapse or search results change.
      const sourcePath = `${prefix}.${i}`
      const key = href ? `href:${href}` : sourcePath
      const expanded = subitems?.length ? !collapsed.has(entry) : undefined
      const row = { key, label, href, entry }
      if (match) {
        if (
          href &&
          (label.toLowerCase().includes(match) || path.some((p) => p.toLowerCase().includes(match)))
        )
          rows.push({ ...row, depth: 0, context: path.join(' › ') })
      } else rows.push({ ...row, depth: path.length, expanded })
      if (subitems && (match || expanded)) {
        path.push(label)
        visit(subitems, sourcePath)
        path.pop()
      }
    }
  }
  visit(outline, 'group')
  return rows
}
