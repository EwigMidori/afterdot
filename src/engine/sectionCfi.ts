import * as CFI from 'foliate-js/epubcfi.js'
import type { Navigation } from './book'

// Plain text and Kindle books have no OPF spine. Keep the original section
// indices stable, including non-linear entries, when saving a DOM location.
export function resolveSectionCFI(cfi: string): Navigation {
  const parsed = CFI.parse(cfi)
  const path = 'parent' in parsed ? parsed.parent : parsed
  const index = CFI.fake.toIndex(path.shift())
  if (!path.length) return { index }
  return { index, anchor: (doc) => CFI.toRange(doc, parsed) }
}
