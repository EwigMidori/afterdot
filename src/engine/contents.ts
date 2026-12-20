import type { ContentsEntry, ReaderBook } from './book'

// The EPUB <span> and an unresolved Kindle parent can still name a whole
// volume. Keep the group if it has readable descendants, but never jump to it.
export function readableContents(entries: ContentsEntry[], accept: (href: string) => boolean) {
  const seen = new Set<string>()
  const visit = (items: ContentsEntry[]) => {
    const result: ContentsEntry[] = []
    for (const item of items) {
      const href = item.href && !seen.has(item.href) && accept(item.href) ? item.href : ''
      if (href) seen.add(href)
      const label = item.label?.trim()
      const children: ContentsEntry[] = item.subitems?.length ? visit(item.subitems) : []
      if (!href && !label) result.push(...children)
      else if (children.length) result.push({ label: label || '正文', href, subitems: children })
      else if (href) result.push({ label: label || '正文', href })
    }
    return result
  }
  return visit(entries)
}

export function tableOfContents(book: ReaderBook) {
  const outline = book.toc?.length
    ? book.toc
    : book.sections
        .filter((s) => s.linear !== 'no')
        .map(({ id }, i) => ({ href: id, label: `第 ${i + 1} 节` }))
  const toc: Pick<ContentsEntry, 'label' | 'href'>[] = []
  const first = new Map<string, string>()
  const visit = (entries: ContentsEntry[]) => {
    for (const { href, label, subitems } of entries) {
      if (href) {
        const [id] = book.splitTOCHref(href)
        if (!first.has(id)) first.set(id, label)
        toc.push({ href, label })
      }
      if (subitems) visit(subitems)
    }
  }
  visit(outline)
  // Index the first heading in each spine item once. Resolving every EPUB
  // link against the spine again costs a full linear scan per chapter.
  let heading = toc[0]?.label ?? ''
  const chapters = book.sections.map(({ id }) => {
    heading = first.get(id) ?? heading
    return heading
  })
  return { outline, toc, chapters }
}
