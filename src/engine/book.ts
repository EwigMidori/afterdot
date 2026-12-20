import type { BookReference } from './references'

export class BookFormatError extends Error {}

export interface ContentsEntry {
  label: string
  href: string
  subitems?: ContentsEntry[]
}

export interface Section {
  id: string
  cfi: string
  size: number
  linear?: string
  createDocument?(): Promise<Document>
  load(): Promise<string> | string
  unload(): void
}

export interface Navigation {
  index: number
  anchor?: number | ((doc: Document) => Element | Range | number | null)
}

export interface ReaderBook {
  metadata?: unknown
  getCover?(): Promise<Blob | null>
  bindReferences?(
    doc: Document,
    chapter: string,
    show: ((reference: BookReference) => void) | undefined,
    follow?: (href: string) => void,
  ): () => void
  resolvePosition?(href: string): Promise<Navigation | undefined>
  sections: Section[]
  toc?: ContentsEntry[]
  dir?: string
  transformTarget?: EventTarget
  resolveHref(href: string): Navigation | null
  resolveCFI(cfi: string): Navigation
  splitTOCHref(href: string): string[]
  getTOCFragment(doc: Document, id: string): Element | null
  destroy(): void
}
