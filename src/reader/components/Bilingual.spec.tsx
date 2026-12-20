// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterAll, afterEach, expect, it, vi } from 'vitest'
import { ReadingStudyProvider } from '../../study/ReadingStudy'
import { shortMeaning } from '../gloss/shortMeaning'
import { localGrammar } from '../lib/localGrammar'
import { findDefinition } from '../lib/lookup'
import { Bilingual } from './Bilingual'
import { SentenceCapture } from './Capture'
import { Definition } from './Definition'
import { GrammarGuide } from './GrammarGuide'

vi.hoisted(() => {
  vi.stubGlobal('localStorage', {
    getItem: (key: string) =>
      key === 'prefs' ? JSON.stringify({ profile: 'ja', explanationLanguage: 'en' }) : null,
  })
})
afterEach(cleanup)
afterAll(() => {
  vi.unstubAllGlobals()
})

it('retains the first English sense including its first word', () => {
  expect(shortMeaning('to carry; bring')).toBe('to carry')
  expect(shortMeaning('n. river bank, shore')).toBe('river bank')
  expect(shortMeaning('河岸')).toBe('')
})

it('uses the Japanese sample for English word, sentence and grammar lookups', () => {
  const sentence = '金曜日、祖母が私に、海を持ってきてほしいと言った。'
  const lookup = findDefinition({ text: '祖母', sentence, kind: 'word' })
  expect(lookup).toMatchObject({ reading: 'そぼ', meaning: 'grandmother' })
  expect(lookup.entry?.zh).toContain('my grandmother')
  expect(lookup.pairs).toContainEqual(
    expect.objectContaining({ source: '海', target: 'sea', reading: 'うみ' }),
  )
  expect(localGrammar(sentence)).toContain('「持ってきてほしい」')
  expect(localGrammar('On Friday my grandmother asked me to bring her the sea.')).toBeNull()
})

it('aligns a whole English word and saves the Japanese form, reading and English context', async () => {
  const save = vi.fn()
  const source = '海が見える。'
  const translation = 'You can see the sea from the seaside.'
  const pair = { source: '海', target: 'sea', lemma: '海', reading: 'うみ', gloss: 'sea' }
  const { container } = render(
    <ReadingStudyProvider words={[]} familiar={[]} save={save} report={vi.fn()}>
      <Bilingual language="ja" source={source} translation={translation} pairs={[pair]} bookTitle="海" />
    </ReadingStudyProvider>,
  )
  expect(container.querySelector('blockquote[lang="ja"] mark.match-0')?.textContent).toBe('海')
  expect(container.querySelector('p mark.match-0')?.textContent).toBe('sea')
  const button = screen.getByRole('button', { name: 'Save 海' })
  expect(button.textContent).toContain('うみ')
  await userEvent.click(button)
  expect(save).toHaveBeenCalledWith(
    expect.objectContaining({
      kind: 'word',
      term: '海',
      reading: 'うみ',
      meaning: 'sea',
      explanationLanguage: 'en',
      sentence: source,
      translation,
    }),
  )
})

it('keeps nested English headings and tags quoted Japanese source text', () => {
  render(
    <GrammarGuide
      language="ja"
      source="海が見えません。"
      explanation="Main clause｜The sea is not visible.&#10;>Polite negative verb ending｜「ません」 marks polite negation."
    />,
  )
  expect(
    screen.getByRole('heading', { name: 'Polite negative verb ending' }).closest('li')?.dataset.depth,
  ).toBe('1')
  expect(screen.getByRole('strong').lang).toBe('ja')
})

it('saves the same short selection as either a phrase or a translated sentence', async () => {
  const save = vi.fn()
  const sentence = 'いいですね。'
  const translation = 'That sounds good.'
  const bookTitle = 'Sample'
  render(
    <ReadingStudyProvider words={[]} familiar={[]} save={save} report={vi.fn()}>
      <SentenceCapture sentence={sentence} translation={translation} bookTitle={bookTitle} />
      <Definition
        language="ja"
        dictionary={null}
        loading={false}
        expression={{ term: sentence, sentence, translation, bookTitle, meaning: 'nice' }}
      />
    </ReadingStudyProvider>,
  )
  await userEvent.click(screen.getByRole('button', { name: 'Save sentence' }))
  await userEvent.click(screen.getByRole('button', { name: 'Save いいですね。' }))
  expect(save).toHaveBeenNthCalledWith(
    1,
    expect.objectContaining({ kind: 'sentence', term: sentence, meaning: translation, translation }),
  )
  expect(save).toHaveBeenNthCalledWith(
    2,
    expect.objectContaining({ kind: 'word', term: sentence, meaning: 'nice', translation }),
  )
})
