// @vitest-environment jsdom
import { renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import type { Word } from '../learning/word'
import { highlightLayers } from '../selection/highlights'
import { ReadingStudyProvider, useReadingStudy } from '../study/ReadingStudy'
import { attachHints } from './hints'

class FakeHighlight {
  priority = 0
  readonly ranges: StaticRangeInit[] = []
  add(range: StaticRangeInit) {
    this.ranges.push(range)
  }
}

class FakeStaticRange {
  constructor(readonly init: StaticRangeInit) {}
}

afterEach(() => {
  vi.useRealTimers()
  document.body.innerHTML = ''
  if (document.defaultView) {
    Reflect.deleteProperty(document.defaultView, 'Highlight')
    Reflect.deleteProperty(document.defaultView, 'StaticRange')
    Reflect.deleteProperty(document.defaultView, 'CSS')
  }
})

it('updates hints in place without clearing the active CSS highlight layer first', () => {
  vi.useFakeTimers()
  const view = document.defaultView
  if (!view) throw new Error('missing view')
  const map = new Map<string, FakeHighlight>()
  const setSpy = vi.spyOn(map, 'set')
  const deleteSpy = vi.spyOn(map, 'delete')
  Object.defineProperty(view, 'Highlight', { configurable: true, value: FakeHighlight })
  Object.defineProperty(view, 'StaticRange', { configurable: true, value: FakeStaticRange })
  Object.defineProperty(view, 'CSS', { configurable: true, value: { highlights: map } })

  document.body.innerHTML = '<p>The ephemeral cloud drifted past.</p>'
  const visible = document.createRange()
  visible.selectNodeContents(document.body)

  const levels = new Map([['ephemeral', { lemma: 'ephemeral', level: 5 }]])
  const painter = attachHints(document, {
    prefs: { pure: false, profile: 'en', level: 2 },
    levels,
    familiar: [],
    words: [],
  })
  painter?.show(visible)
  vi.advanceTimersByTime(50)
  expect(map.has(highlightLayers.study.name)).toBe(true)
  expect(setSpy).toHaveBeenCalledTimes(1)
  expect(deleteSpy).not.toHaveBeenCalled()

  // Marking the word familiar updates in place: replaces atomically via set() with zero delete().
  painter?.update({ words: [], familiar: ['ephemeral'] })
  expect(map.has(highlightLayers.study.name)).toBe(true)
  expect(deleteSpy).not.toHaveBeenCalled()
  vi.advanceTimersByTime(50)
  expect(setSpy).toHaveBeenCalledTimes(2)
  expect(deleteSpy).not.toHaveBeenCalled()

  painter?.dispose()
  expect(deleteSpy).toHaveBeenCalledTimes(1)
})

it('keeps hints stable and ignores sentence bookmarks in hintSnapshot signature', () => {
  const baseWord: Word = {
    id: 'w1',
    explanationLanguage: 'zh-Hans',
    kind: 'word',
    term: 'ephemeral',
    lemma: 'ephemeral',
    meaning: '短暂',
    bookTitle: 'Test',
    sentence: 'An ephemeral rain.',
    translation: '',
    status: 'learning',
    created: 1,
  }
  const sentenceItem: Word = {
    id: 's1',
    explanationLanguage: 'zh-Hans',
    kind: 'sentence',
    term: 'An ephemeral rain fell quietly.',
    meaning: '一场短暂的雨静静落下。',
    bookTitle: 'Test',
    sentence: 'An ephemeral rain fell quietly.',
    translation: '一场短暂的雨静静落下。',
    status: 'learning',
    created: 2,
  }
  const save = vi.fn(async () => {})
  const report = vi.fn()
  let currentWords: Word[] = [baseWord]
  let currentFamiliar: string[] = []

  const { result, rerender } = renderHook(() => useReadingStudy(), {
    wrapper: ({ children }) => (
      <ReadingStudyProvider words={currentWords} familiar={currentFamiliar} save={save} report={report}>
        {children}
      </ReadingStudyProvider>
    ),
  })
  const initialHints = result.current.hints
  const initialSig = result.current.hintSnapshot.signature

  // Adding a sentence keeps both hints function and signature unchanged.
  currentWords = [baseWord, sentenceItem]
  rerender()
  expect(result.current.hints).toBe(initialHints)
  expect(result.current.hintSnapshot.signature).toBe(initialSig)

  // Adding a familiar word keeps hints function stable while updating only the signature.
  currentFamiliar = ['ephemeral']
  rerender()
  expect(result.current.hints).toBe(initialHints)
  expect(result.current.hintSnapshot.signature).not.toBe(initialSig)
})
