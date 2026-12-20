import { mountReader } from '../../src/engine/reader.ts'

const container = document.querySelector('main')
const file = () => document.querySelector('input').files[0]
const style = {
  flow: 'paginated',
  background: '#faf9f6',
  foreground: '#22221f',
  fontFamily: '"Source Serif 4", Georgia, serif',
  lineHeight: 1.78,
  fontSize: 20,
}
const waitFrame = () => new Promise((resolve) => requestAnimationFrame(() => resolve()))
let session
let current
let doc
let saved
let toc
let controller
let count = 0
let lastDocument = 0
const errors = []
const mount = async (initialCfi) => {
  controller = new AbortController()
  session = await mountReader(container, file(), {
    style,
    initialCfi,
    signal: controller.signal,
    onDocument(value) {
      doc = value
      lastDocument = performance.now()
    },
    onLocation(location) {
      current = location
      count++
    },
    onError(error) {
      errors.push(error.message)
    },
  })
  toc = session.toc.filter((entry) => !entry.label.includes('LICENSE'))
}
const metrics = () => {
  const frame = doc.defaultView.frameElement.getBoundingClientRect()
  const walk = doc.createTreeWalker(doc.body, NodeFilter.SHOW_TEXT)
  const rendered = []
  for (let node = walk.nextNode(); node; node = walk.nextNode()) {
    if (!node.textContent.trim() || node.parentElement.closest('style,script,rt')) continue
    const range = doc.createRange()
    range.selectNodeContents(node)
    const found = [...range.getClientRects()].find(
      (rect) => rect.right + frame.left > 1 && rect.left + frame.left < innerWidth - 1 && rect.height > 0,
    )
    if (found) rendered.push(node.textContent.trim().slice(0, 50))
    if (rendered.length > 3) break
  }
  const firstImage = doc.querySelector('image')
  const visibleImages = [...doc.querySelectorAll('img,image,svg')].filter((image) => {
    const rect = image.getBoundingClientRect()
    return rect.left + frame.left < innerWidth - 1 && rect.right + frame.left > 1 && rect.height > 0
  }).length
  return {
    heading: current.chapter,
    href: current.href,
    progress: current.progress,
    cfi: current.cfi,
    cover: firstImage ? Boolean(firstImage.href.baseVal?.startsWith('blob:')) : undefined,
    text: rendered.join(' ').slice(0, 110),
    ruby: doc.querySelectorAll('rt').length,
    images: doc.images.length,
    visibleImages,
    broken: [...doc.images].filter((i) => !i.naturalHeight).length,
    paragraphs: doc.querySelectorAll('p').length,
    font: getComputedStyle(doc.querySelector('p') ?? doc.body).fontFamily,
  }
}
window.bench = {
  async initialize() {
    const path = '/src/library/inspect.ts'
    const { inspectBook } = await import(/* @vite-ignore */ path)
    const start = performance.now()
    const { cover, ...info } = await inspectBook(file())
    return { ...info, cover: cover?.length, inspect: Math.round(performance.now() - start) }
  },
  async run(stage) {
    const before = count
    const start = performance.now()
    if (stage === 'first') await mount()
    else if (stage === 'reopen') {
      saved = current
      controller.abort()
      await mount(saved.cfi)
    } else if (stage === 'next' || stage === 'nextAgain' || stage === 'inside') session.next()
    else if (stage === 'previous') session.prev()
    else if (typeof stage === 'number') session.goTo(session.toc[stage].href)
    else if (['quarter', 'half', 'threeQuarter'].includes(stage))
      session.goTo({ quarter: 0.25, half: 0.5, threeQuarter: 0.75 }[stage])
    else {
      const last = toc.length - 1
      const chapter = toc.find((s) => /chapter\s+i\b/i.test(s.label)) ?? toc[0]
      const target = {
        middle: toc[Math.floor(last / 2)],
        last: toc[last],
        start: chapter,
        chapter: toc[Math.min(4, last)],
      }[stage]
      session.goTo(target.href)
    }
    while (before === count && performance.now() - start < 5500) await waitFrame()
    if (before === count) throw new Error(stage + ' missing relocation ' + errors.join(', '))
    const relocated = performance.now()
    await doc.fonts.ready
    const fonts = performance.now()
    await Promise.allSettled([...doc.images].map((img) => img.decode()))
    const decoded = performance.now()
    await waitFrame()
    await waitFrame()
    return {
      elapsed: Math.round(performance.now() - start),
      layout: Math.round(relocated - Math.max(start, lastDocument)),
      load: Math.max(0, Math.round(lastDocument - start)),
      fonts: Math.round(fonts - relocated),
      decode: Math.round(decoded - fonts),
      ...metrics(),
    }
  },
  entries() {
    return session.toc
  },
  finish() {
    controller?.abort()
    return {
      chapters: session.toc.length,
      restored: saved.cfi === current.cfi,
      shift: Math.abs(current.progress - saved.progress),
      errors,
    }
  },
}
