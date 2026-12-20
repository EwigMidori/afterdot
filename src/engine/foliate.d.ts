// Only the contracts consumed by SLReader, checked against the pinned foliate-js source.
declare module 'foliate-js/paginator.js' {
  export class Paginator extends HTMLElement {
    open(book: import('./book').ReaderBook): void
    render(): void
    setStyles(css: string): void
    goTo(target: import('./book').Navigation): Promise<void>
    scrollToAnchor(anchor: number | Range): Promise<void>
    snap(vx: number, vy: number): void
    firstSection(): Promise<void>
    next(): Promise<void>
    prev(): Promise<void>
    getContents(): Array<{ index: number; doc: Document }>
    readonly scrolled: boolean
    readonly sideProp: 'width' | 'height'
    readonly size: number
    readonly page: number
    readonly pages: number
    readonly atStart: boolean
    readonly atEnd: boolean
    readonly start: number
    readonly end: number
    readonly viewSize: number
    destroy(): void
  }
}

declare module 'foliate-js/epubcfi.js' {
  interface Step {
    index: number
    id?: string
    offset?: number
  }
  type Path = Step[][]
  type Parsed = Path | { parent: Path; start: Path; end: Path }
  export const fake: {
    fromIndex(index: number): string
    toIndex(path: Step[] | undefined): number
  }
  export function parse(cfi: string): Parsed
  export function collapse(cfi: Parsed, toEnd?: boolean): Path
  export function compare(a: Path, b: Path): number
  export function toRange(doc: Document, cfi: Parsed): Range
  export function fromRange(range: Range): string
  export function joinIndir(base: string, fragment: string): string
}

declare module 'foliate-js/progress.js' {
  export class SectionProgress {
    constructor(sections: import('./book').Section[], sizePerLoc: number, sizePerTimeUnit: number)
    getProgress(index: number, fraction: number, size?: number): { fraction: number }
    getSection(progress: number): [number, number]
  }
  export class TOCProgress {
    init(options: {
      toc: import('./book').ContentsEntry[]
      ids: string[]
      splitHref: (href: string) => string[]
      getFragment: (doc: Document, id: string) => Element | null
    }): Promise<void>
    getProgress(index: number, range: Range): import('./book').ContentsEntry | null
  }
}

declare module 'foliate-js/epub.js' {
  export class EPUB {
    constructor(loader: {
      loadText: (name: string) => Promise<string> | null
      loadBlob: (name: string) => Promise<Blob> | null
      getSize: (name: string) => number
    })
    init(): Promise<
      import('./book').ReaderBook & {
        transformTarget: EventTarget
        metadata: unknown
        getCover(): Promise<Blob | null>
        resources: { manifest: { href: string; mediaType: string }[] }
      }
    >
  }
}

declare module 'foliate-js/mobi.js' {
  export interface MobiSection {
    size: number
    linear?: string
    load(): Promise<string>
    createDocument(): Promise<Document>
  }
  export interface MobiBook {
    metadata: unknown
    dir?: string
    rendition?: { layout: string }
    sections: MobiSection[]
    toc?: import('./book').ContentsEntry[]
    getCover(): Promise<Blob | undefined>
    splitTOCHref(href: string): [number, unknown]
    getTOCFragment(doc: Document, fragment: unknown): Element | null
    resolveHref(
      href: string,
    ):
      | { index: number; anchor: (doc: Document) => Element | null }
      | Promise<{ index: number; anchor: (doc: Document) => Element | null } | undefined>
    destroy(): void
  }
  export class MOBI {
    constructor(options: { unzlib: typeof import('fflate').unzlibSync })
    open(file: Blob): Promise<MobiBook>
    headers: { palmdoc: { encryption: number }; mobi: { version: number } }
  }
}

declare module 'foliate-js/vendor/zip.js' {
  export function configure(options: { useWebWorkers: boolean }): void
  export class BlobReader {
    constructor(source: Blob)
  }
  export class TextWriter {
    readonly text: string
  }
  export class BlobWriter {
    constructor(type?: string)
  }
  interface Entry {
    filename: string
    uncompressedSize: number
    encrypted: boolean
    directory: boolean
    compressedSize: number
    getData(writer: TextWriter): Promise<string>
    getData(writer: BlobWriter): Promise<Blob>
  }
  export class ZipReader {
    constructor(source: BlobReader)
    getEntries(): Promise<Entry[]>
    getEntriesGenerator(): AsyncGenerator<Entry>
  }
}
