import { unzlibSync } from 'fflate'
import { fake } from 'foliate-js/epubcfi.js'
import { MOBI, type MobiBook, type MobiSection } from 'foliate-js/mobi.js'
import { BookFormatError, type Navigation, type ReaderBook, type Section } from './book'
import { prepareChapter } from './chapter'
import { readableContents } from './contents'
import { verifyMobiHeader } from './mobi-header'
import { bindReferences, kindlePosition, noteText } from './references'
import { resolveSectionCFI } from './sectionCfi'

// Both Kindle parsers return a blob URL. Keep that URL out of the iframe:
// only the sanitized copy may reach the renderer. Foliate owns the original.
async function chapterHtml(section: MobiSection) {
  const url = await section.load()
  if (!url.startsWith('blob:')) throw new BookFormatError('书籍章节资源无效。')
  const response = await fetch(url)
  if (!response.ok) throw new BookFormatError('无法读取书籍章节。')
  return prepareChapter(await response.text(), true)
}

function adaptSection(source: MobiSection, index: number): Section {
  let url: string | undefined
  let pending: Promise<string> | undefined
  const skipped = source.linear === 'no' || !source.size
  return {
    id: `kindle-${index}`,
    cfi: fake.fromIndex(index),
    size: skipped ? 0 : source.size,
    linear: skipped ? 'no' : undefined,
    createDocument: () => source.createDocument(),
    load() {
      if (url) return url
      if (skipped) throw new BookFormatError('此章节无正文。')
      if (pending) return pending
      const task: Promise<string> = chapterHtml(source)
        .then((html) => {
          if (task !== pending) throw new Error('书籍已关闭')
          url = URL.createObjectURL(new Blob([html], { type: 'text/html;charset=utf-8' }))
          return url
        })
        .finally(() => {
          if (pending === task) pending = undefined
        })
      pending = task
      return task
    },
    unload() {
      pending = undefined
      if (url) URL.revokeObjectURL(url)
      url = undefined
    },
  }
}

// A pagebreak before the closing tags can leave MOBI6 with an empty last page.
// Preserve the indices for TOC offsets and saved positions.
async function checkEdges(source: MobiBook, sections: Section[]) {
  const probe = async (index: number) => {
    const item = sections[index]
    if (item.linear === 'no') return false
    const doc = await source.sections[index].createDocument()
    const root = doc.body ?? doc.documentElement
    for (const node of root.querySelectorAll('script,style,noscript,template,[hidden]')) node.remove()
    if (root.textContent?.replace(/[\s\u200b\ufeff]/gu, '') || root.querySelector('img,svg')) return true
    item.linear = 'no'
    item.size = 0
    return false
  }
  let first = 0
  while (first < sections.length && !(await probe(first))) first++
  if (first === sections.length) throw new BookFormatError('书籍未包含可读章节。')
  for (let i = sections.length - 1; i > first && sections[i].size < 2048; i--) {
    if (await probe(i)) break
  }
}

function navigation(source: MobiBook, sections: Section[]) {
  const targets = new Map<string, { index: number; fragment?: unknown }>()
  const toc = readableContents(source.toc ?? [], (href) => {
    if (!kindlePosition.test(href)) return false
    // KF8 resolves fragment selectors lazily while loading a section.
    const [index, fragment] = source.splitTOCHref(href)
    if (!sections[index]?.size) return false
    targets.set(href, { index, fragment })
    return true
  })
  if (!toc.length) {
    for (const [index, section] of sections.entries()) {
      if (!section.size) continue
      targets.set(section.id, { index })
      toc.push({ label: `第 ${toc.length + 1} 节`, href: section.id })
    }
  }
  const getTOCFragment = (doc: Document, href: string) => {
    const fragment = targets.get(href)?.fragment
    return fragment === undefined ? null : source.getTOCFragment(doc, fragment)
  }
  return {
    toc,
    resolveHref(href: string): Navigation | null {
      const target = targets.get(href)
      return target ? { index: target.index, anchor: (doc) => getTOCFragment(doc, href) ?? 0 } : null
    },
    splitTOCHref(href: string) {
      const target = targets.get(href)
      return target ? [sections[target.index].id, href] : []
    },
    getTOCFragment,
    resolveCFI: resolveSectionCFI,
  }
}

function notes(source: MobiBook, sections: Section[]) {
  return bindReferences(async (doc, chapter, href) => {
    if (!kindlePosition.test(href)) throw new Error('脚注位置无效')
    const target = await source.resolveHref(href)
    if (!target || !sections[target.index]?.size) throw new Error('无法找到脚注')
    const content =
      sections[target.index].id === chapter
        ? doc
        : new DOMParser().parseFromString(await chapterHtml(source.sections[target.index]), 'text/html')
    const element = target.anchor(content)
    const text = element && noteText(element)
    if (!text) throw new Error('缺少脚注内容')
    return text
  })
}

export async function readMobi(file: File): Promise<ReaderBook> {
  let opened: MobiBook | undefined
  try {
    await verifyMobiHeader(file)
    const parser = new MOBI({ unzlib: unzlibSync })
    const source = await parser.open(file)
    opened = source
    if (source.rendition?.layout === 'pre-paginated')
      throw new BookFormatError('暂不支持固定版式的 Kindle 书籍，请选择可重排版本。')
    const sections = source.sections.map(adaptSection)
    await checkEdges(source, sections)
    return {
      metadata: source.metadata,
      dir: source.dir,
      sections,
      ...navigation(source, sections),
      async resolvePosition(href) {
        return source.resolveHref(href)
      },
      getCover: async () => (await source.getCover()) ?? null,
      bindReferences: notes(source, sections),
      destroy() {
        for (const section of sections) section.unload()
        source.destroy()
      },
    }
  } catch (cause) {
    opened?.destroy()
    if (cause instanceof BookFormatError) throw cause
    throw new BookFormatError('无法打开 MOBI 或 AZW3，请检查文件是否完整。', { cause })
  }
}
