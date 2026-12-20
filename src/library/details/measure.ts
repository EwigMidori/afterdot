import { z } from 'zod'
import type { Section } from '../../engine/book'
import { openBook } from '../../engine/formats'
import { describeBook } from '../../engine/metadata'
import type { Language } from '../../language/courses'
import { chapterText } from '../../language/lib/chapter-text'
import { t } from '../../language/pairs'
import type { Book } from '../data'
import { textLength } from './length'
import { plainTextStats } from './plainText'

const stats = z.object({ length: z.int().nonnegative(), chapters: z.int().positive() })

async function countInWorker(file: File, profile: Language, signal: AbortSignal) {
  const worker = new Worker(new URL('./text-worker.ts', import.meta.url), { type: 'module' })
  const listeners = new AbortController()
  try {
    return await new Promise<z.infer<typeof stats>>((resolve, reject) => {
      const fail = () => reject(new Error(t('统计失败', 'Count failed')))
      signal.addEventListener('abort', () => reject(signal.reason), { signal: listeners.signal })
      worker.onerror = fail
      worker.onmessageerror = fail
      worker.onmessage = (event: MessageEvent<unknown>) => {
        const result = stats.safeParse(event.data)
        if (result.success) resolve(result.data)
        else fail()
      }
      worker.postMessage({ file, profile })
    })
  } finally {
    listeners.abort()
    worker.terminate()
  }
}

// Sample across uncompressed text bytes for large books. Long chapters may
// cover more than one sample point, but only need one parse.
export async function estimateSections(sections: Section[], profile: Language, signal: AbortSignal) {
  const readable = sections.filter((s) => s.linear !== 'no' && s.size > 0)
  const total = readable.reduce((bytes, s) => bytes + s.size, 0)
  const full = total <= 1_500_000 && readable.length <= 64
  const samples = 32
  let bytes = 0
  let sample = 0
  let estimate = 0
  let start = performance.now()
  const yieldThread = async () => {
    await new Promise((resolve) => setTimeout(resolve, 0))
    signal.throwIfAborted()
    start = performance.now()
  }
  for (const section of readable) {
    bytes += section.size
    const previous = sample
    while (sample < samples && (sample + 0.5) * total < bytes * samples) sample++
    if (!full && previous === sample) continue
    if (performance.now() - start > 6) await yieldThread()
    signal.throwIfAborted()
    if (!section.createDocument) throw new Error(t('无法读取正文', 'Could not read text'))
    const doc = await section.createDocument()
    signal.throwIfAborted()
    if (!doc.body || doc.querySelector('parsererror'))
      throw new Error(t('章节解析失败', 'Could not parse chapter'))
    for (const nav of doc.body.querySelectorAll('nav')) nav.remove()
    // Read a detached chapter using the same ruby, inline and hidden-text
    // boundaries as the reader. Never render images or create a second iframe.
    let count = 0
    for (const { text } of chapterText(doc)) {
      count += textLength(text, profile)
      if (performance.now() - start > 6) await yieldThread()
    }
    estimate += full ? count : ((count / section.size) * total * (sample - previous)) / samples
  }
  return Math.round(estimate)
}

export async function measure(file: File, book: Book, signal: AbortSignal) {
  signal.throwIfAborted()
  if (book.format === 'txt') {
    return file.size < 64 * 1024
      ? plainTextStats(file, book.profile)
      : countInWorker(file, book.profile, signal)
  }
  const source = await openBook(file)
  try {
    const chapters = book.chapters ?? describeBook(source).chapters
    const length = await estimateSections(source.sections, book.profile, signal)
    return { chapters, length }
  } finally {
    source.destroy()
  }
}
