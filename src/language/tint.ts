import { highlightLayers, highlightRegistry, publishHighlight } from '../selection/highlights'
import { attachBeeLine } from './beeline'
import type { Language } from './courses'
import { chapterText, intersections } from './lib/chapter-text'
import type { Span } from './lib/tokenize'
import { latin } from './lib/word-pattern'
import { languageProfile } from './profile'

export type ReadingTint = 'off' | 'pos-calm' | 'beeline'

export interface TintPreferences {
  pure: boolean
  profile: Language
  readingTint: ReadingTint
  scrolled?: boolean
}

export interface TintController {
  show: (visible: Range, options?: { immediate?: boolean; force?: boolean }) => void
  invalidate?: () => void
  pause?: () => void
  dispose: () => void
}

export function functionWordSpans(text: string, words: ReadonlySet<string>): Span[] {
  const spans: Span[] = []
  latin.lastIndex = 0
  for (const match of text.matchAll(latin)) {
    const token = match[0].toLowerCase()
    if (words.has(token)) spans.push({ start: match.index, end: match.index + match[0].length })
  }
  return spans
}

export function supportsReadingTint(profile: Language) {
  return Boolean(languageProfile(profile).functionWords?.size)
}

export function attachReadingTint(doc: Document, prefs: TintPreferences): TintController | undefined {
  if (prefs.pure || prefs.readingTint === 'off' || !doc.body) return
  if (prefs.readingTint === 'beeline') return attachBeeLine(doc, { scrolled: prefs.scrolled })
  const words = languageProfile(prefs.profile).functionWords
  if (!words?.size) return
  const registry = highlightRegistry(doc)
  const view = doc.defaultView
  if (!registry || !view?.StaticRange) return

  let timer: number | undefined
  let clearPublished: (() => void) | undefined

  const show = (visible: Range) => {
    if (visible.startContainer.ownerDocument !== doc) return
    view.clearTimeout(timer)
    const marker = new view.Highlight()
    const segments = chapterText(doc, visible)
    const scan = () => {
      const start = view.performance.now()
      do {
        const block = segments.next()
        if (block.done) {
          clearPublished = publishHighlight(doc, highlightLayers.posCalm, marker)
          return
        }
        const marks = functionWordSpans(block.value.text, words)
        for (const part of intersections(block.value.spans, marks)) {
          marker.add(new view.StaticRange(part))
        }
      } while (view.performance.now() - start < 4)
      timer = view.setTimeout(scan, 8)
    }
    timer = view.setTimeout(scan, 0)
  }

  return {
    show,
    pause() {
      view.clearTimeout(timer)
    },
    dispose() {
      view.clearTimeout(timer)
      clearPublished?.()
      clearPublished = undefined
    },
  }
}
