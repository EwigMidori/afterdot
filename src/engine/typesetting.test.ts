import { describe, expect, it } from 'vitest'
import { chapterCss } from './typesetting'

const baseStyle = {
  fontSize: 18,
  flow: 'paginated' as const,
  background: '#191918',
  foreground: '#deded9',
  fontFamily: 'serif',
  lineHeight: 1.6,
}

describe('chapterCss nightImages', () => {
  it('omits image filters when undefined or original', () => {
    expect(chapterCss(baseStyle)).not.toContain('filter:')
    expect(chapterCss({ ...baseStyle, nightImages: 'original' })).not.toContain('filter:')
  })

  it('applies soft dimming filter for dim mode', () => {
    const css = chapterCss({ ...baseStyle, nightImages: 'dim' })
    expect(css).toContain('img,svg { filter: brightness(0.84) contrast(0.96); }')
  })

  it('applies invert + hue-rotate filter for invert mode', () => {
    const css = chapterCss({ ...baseStyle, nightImages: 'invert' })
    expect(css).toContain('img,svg { filter: invert(1) hue-rotate(180deg); }')
  })
})
