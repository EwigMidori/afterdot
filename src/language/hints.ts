import type { Word } from '../learning/word'
import { highlightLayers, publishHighlight } from '../selection/highlights'
import type { Language } from './courses'
import { chapterText, intersections } from './lib/chapter-text'
import { prepareHintRules } from './lib/hint-rules'
import { collectLabels, type InlineMarks } from './lib/inline-marks'
import type { ReadingOptions, ReadingWord } from './lib/reading-words'
import type { LevelIndex } from './lib/resources'
import type { Span } from './lib/tokenize'

export interface HintPreferences {
  pure: boolean
  profile: Language
  level: number
  readings?: ReadingOptions
  publish?: (marks: InlineMarks) => void
  gloss?: boolean
}

interface Options {
  prefs: HintPreferences
  levels: LevelIndex
  familiar: readonly string[]
  words: readonly Word[]
}

type Choose = (text: string, annotations?: ReadingWord[]) => Span[]

function* batches(
  doc: Document,
  visible: Range,
  choose: Choose,
  prefs: HintPreferences,
  labels: InlineMarks,
) {
  for (const { text, spans } of chapterText(doc, visible)) {
    const readings: ReadingWord[] | undefined = prefs.readings ? [] : undefined
    const marks = choose(text, readings)
    if (prefs.publish) collectLabels(labels, spans, readings ?? [], prefs.gloss ? marks : [])
    yield intersections(spans, marks)
  }
}

export function attachHints(doc: Document, { prefs, levels, familiar, words }: Options) {
  const view = doc.defaultView
  if (prefs.pure || !doc.body || !view) return
  const registry = view.Highlight && view.StaticRange ? view.CSS?.highlights : undefined
  if (!registry && !prefs.publish) return
  let currentWords = words
  let currentFamiliar = familiar
  let lastVisible: Range | undefined
  const createRules = () =>
    prepareHintRules({
      language: prefs.profile,
      level: prefs.level,
      levels,
      readings: prefs.readings,
      familiar: currentFamiliar,
      words: currentWords,
    })
  let rules = createRules()
  let choose: Choose | undefined
  let timer: number | undefined
  let clearPublished: (() => void) | undefined

  const show = (visible: Range) => {
    if (visible.startContainer.ownerDocument !== doc) return
    lastVisible = visible
    view.clearTimeout(timer)
    // Build off-screen and replace the registry entry once. Mutating an
    // active highlight every few ms invalidates paint across the chapter.
    const marker = registry ? new view.Highlight() : undefined
    const labels: InlineMarks = { terms: [], readings: [], native: new Set() }
    let segments: ReturnType<typeof batches> | undefined
    const scan = () => {
      const start = view.performance.now()
      do {
        if (!choose) {
          const rule = rules.next()
          if (!rule.done) continue
          choose = rule.value
        }
        segments ??= batches(doc, visible, choose, prefs, labels)
        const block = segments.next()
        if (block.done) {
          if (marker) clearPublished = publishHighlight(doc, highlightLayers.study, marker)
          prefs.publish?.(labels)
          return
        }
        if (marker) for (const part of block.value) marker.add(new view.StaticRange(part))
      } while (view.performance.now() - start < 4)
      timer = view.setTimeout(scan, 8)
    }
    timer = view.setTimeout(scan, 0)
  }
  const update = (next: { words: readonly Word[]; familiar: readonly string[] }) => {
    currentWords = next.words
    currentFamiliar = next.familiar
    rules = createRules()
    choose = undefined
    // Keep the currently published highlight intact until the refreshed scan finishes.
    if (lastVisible && lastVisible.startContainer.ownerDocument === doc) show(lastVisible)
  }
  return {
    show,
    update,
    dispose() {
      view.clearTimeout(timer)
      clearPublished?.()
      clearPublished = undefined
    },
  }
}
