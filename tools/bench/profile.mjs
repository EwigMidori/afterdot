import DOMPurify from 'dompurify'
import { EPUB } from 'foliate-js/epub.js'
import { epubArchive } from '../../src/engine/archive'
import { verifySpine } from '../../src/engine/spine'
import { readCover } from '../../src/engine/metadata'
import { readEpub } from '../../src/engine/epub'

const median = (items) => Math.round(items.toSorted((a, b) => a - b)[Math.floor(items.length / 2)] * 10) / 10
async function round(file) {
  const timing = { probeSanitize: 0, visiblePages: 0, renderSanitize: 0 }
  const original = DOMPurify.sanitize
  let phase = 'probeSanitize'
  DOMPurify.sanitize = (...args) => {
    const start = performance.now()
    try {
      return original(...args)
    } finally {
      timing[phase] += performance.now() - start
    }
  }
  let opened
  try {
    const start = performance.now()
    const archive = await epubArchive(file)
    const initialized = performance.now()
    timing.archive = initialized - start
    const book = await new EPUB(archive).init()
    opened = book
    const spine = performance.now()
    timing.opfAndContents = spine - initialized
    const probed = {
      ...archive,
      loadText: (name) => {
        timing.visiblePages++
        return archive.loadText(name)
      },
    }
    await verifySpine(book, book.resources.manifest, probed)
    const checked = performance.now()
    timing.verify = checked - spine
    await readCover(book)
    timing.artwork = performance.now() - checked
    timing.inspection = performance.now() - start
    book.destroy()
    phase = 'reopenSanitize'
    timing.reopenSanitize = 0
    const next = performance.now()
    const reopened = await readEpub(file)
    opened = reopened
    const ready = performance.now()
    timing.reopen = ready - next
    phase = 'renderSanitize'
    const active = reopened.sections.find((s) => s.linear !== 'no')
    timing.firstBytes = active.size
    await active.load()
    timing.render = performance.now() - ready
    return timing
  } finally {
    opened?.destroy()
    DOMPurify.sanitize = original
  }
}

export async function profile(file) {
  await round(file)
  const records = []
  for (let i = 0; i < 9; i++) records.push(await round(file))
  return Object.fromEntries(Object.keys(records[0]).map((key) => [key, median(records.map((s) => s[key]))]))
}
