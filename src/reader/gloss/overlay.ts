import type { Language } from '../../language/courses'
import type { InlineMarks } from '../../language/lib/inline-marks'
import { resolveRange } from '../../selection/text'
import { type Label, layout } from './layout'
import { type GlossTarget, shortMeaning } from './resolve'

// Siblings of the iframe never enter the book's CFI or selection tree.
export function inlineOverlay(doc: Document, scrolled: boolean) {
  const frame = doc.defaultView?.frameElement
  const wrapper = frame?.parentElement
  const viewport = wrapper?.parentElement
  if (!frame || !wrapper || !viewport) return
  const owner = frame.ownerDocument
  const layer = owner.createElement('div')
  layer.setAttribute('aria-hidden', 'true')
  Object.assign(layer.style, {
    position: 'absolute',
    inset: '0',
    overflow: 'hidden',
    pointerEvents: 'none',
    userSelect: 'none',
    color: 'var(--foreground)',
    fontFamily: 'system-ui, sans-serif',
  })
  const furigana = owner.createElement('div')
  furigana.dataset.furigana = ''
  furigana.lang = 'ja'
  const glosses = owner.createElement('div')
  glosses.dataset.inlineGloss = ''
  layer.append(furigana, glosses)
  wrapper.append(layer)

  const draw = (marks: InlineMarks) => {
    const source = frame.getBoundingClientRect()
    const base = wrapper.getBoundingClientRect()
    const bounds = viewport.getBoundingClientRect()
    const visible = {
      left: bounds.left - source.left,
      top: bounds.top - source.top,
      width: bounds.width,
      height: bounds.height,
    }
    // Include adjacent text already supplied by chapterText. Keep the labels
    // mounted through page animations and the paginator's scroll debounce.
    const clip = scrolled
      ? { ...visible, top: visible.top - visible.height, height: visible.height * 3 }
      : { ...visible, left: visible.left - visible.width, width: visible.width * 3 }
    const { readings, gloss } = layout(doc, clip, marks)
    const makeLabel = ({ left, top, width, height, scale, size }: Label) => {
      const label = owner.createElement('span')
      Object.assign(label.style, {
        position: 'absolute',
        left: `${left + source.left - base.left}px`,
        top: `${top + source.top - base.top}px`,
        width: `${width / scale}px`,
        height: `${height}px`,
        fontSize: `${size}px`,
        opacity: '0.78',
        transformOrigin: 'left center',
        transform: scale === 1 ? 'none' : `scaleX(${scale})`,
        textAlign: 'center',
        whiteSpace: 'nowrap',
        lineHeight: '1',
      })
      return label
    }
    const fragment = owner.createDocumentFragment()
    for (const { box, text } of readings) {
      const label = makeLabel(box)
      label.textContent = text
      fragment.append(label)
    }
    furigana.replaceChildren(fragment)
    return (language: Language) => {
      const staged = owner.createDocumentFragment()
      const targets: GlossTarget[] = []
      let committed = false
      const commit = () => {
        if (committed) return
        committed = true
        glosses.replaceChildren(staged)
      }
      for (const mark of marks.terms) {
        if (targets.length >= 12) break
        const position = gloss(mark, visible)
        if (!position) continue
        const target = resolveRange(doc, language, position.range)
        if (!target || target.lookup.text.length > 96) continue
        targets.push({
          lookup: { ...target.lookup, kind: 'word' },
          write(value) {
            const text = shortMeaning(value)
            if (!text) return
            const label = makeLabel(position.box)
            Object.assign(label.style, { overflow: 'hidden', textOverflow: 'ellipsis' })
            label.textContent = text
            // Swap out stale glosses atomically on the first new label so scrolling never blanks first.
            if (!committed) {
              staged.append(label)
              commit()
            } else {
              glosses.append(label)
            }
          },
        })
      }
      return { targets, commit }
    }
  }
  return { layer, viewport, draw, glosses }
}
