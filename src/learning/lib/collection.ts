import { normalizeTerm } from '../../language/courses'
import { compareSenses, describeSense, expressionKey } from '../domain/senses'
import { type Example, isSentence, type ReviewEntry, type Word } from '../schema'

type Candidate = Pick<Word, 'kind' | 'term' | 'lemma' | 'meaning' | 'sentence' | 'bookTitle'> &
  Partial<Pick<Word, 'explanationLanguage'>>
interface Save extends Word {
  // Only the write command carries this condition. It never enters the stored record.
  requirePending?: boolean
}
type ContextKey = Pick<Example, 'kind' | 'sentence' | 'bookTitle' | 'term'>
function exampleKey(context: ContextKey) {
  return JSON.stringify([
    isSentence(context),
    context.bookTitle,
    normalizeTerm(context.term),
    normalizeTerm(context.sentence).replace(/[“”]/gu, '"'),
  ])
}
function sameExample(left: ContextKey, right: ContextKey) {
  return exampleKey(left) === exampleKey(right)
}

function mainExample(word: Word): Example {
  const { kind, term, bookTitle, sentence, translation, reading, lemma } = word
  return { kind, term, bookTitle, sentence, translation, reading, lemma }
}

export function examplesOf(word: Word): Example[] {
  return [mainExample(word), ...(word.contexts ?? [])]
}

interface Found {
  word: Word
  sameContext: boolean
}

export function findCollection(words: readonly Word[], candidate: Candidate): Found | undefined {
  const key = expressionKey(candidate)
  const language = candidate.explanationLanguage ?? 'zh-Hans'
  const desired = describeSense(candidate.meaning, language)
  let exact: Found | undefined
  let primary: Found | undefined
  let ambiguous = false
  for (const word of words) {
    if (word.explanationLanguage !== language || expressionKey(word) !== key) continue
    const sense = describeSense(word.meaning, language)
    const match = compareSenses(sense, desired)
    if (match === 'different' || (match === 'primary' && isSentence(candidate))) continue
    const contextKey = exampleKey(candidate)
    const sameContext =
      exampleKey(word) === contextKey ||
      Boolean(word.contexts?.some((context) => exampleKey(context) === contextKey))
    if (match === 'exact') {
      if (sameContext) return { word, sameContext }
      if (desired.text && !exact) exact = { word, sameContext }
    } else if (!primary || (sameContext && !primary.sameContext)) {
      primary = { word, sameContext }
      ambiguous = false
    } else if (
      primary.sameContext === sameContext &&
      compareSenses(describeSense(primary.word.meaning, language), sense) === 'different'
    ) {
      ambiguous = true
    }
  }
  return exact ?? (ambiguous ? undefined : primary)
}

// Build once for a snapshot. Incoming captures still check the latest transaction via upsertWord.
export function collectionLookup(words: readonly Word[]) {
  const index = new Map<string, Word[]>()
  for (const word of words) {
    const key = expressionKey(word)
    const bucket = index.get(key)
    if (bucket) bucket.push(word)
    else index.set(key, [word])
  }
  return (candidate: Candidate) => findCollection(index.get(expressionKey(candidate)) ?? [], candidate)
}

function appendExamples(target: Word, incoming: Word) {
  const all = new Map<string, Example>()
  for (const example of [...examplesOf(target), ...examplesOf(incoming)]) {
    const key = exampleKey(example)
    const known = all.get(key)
    if (!known) all.set(key, example)
    else
      all.set(key, {
        ...known,
        translation: known.translation || example.translation,
        reading: known.reading || example.reading,
        lemma: known.lemma || example.lemma,
      })
  }
  const [primary, ...contexts] = all.values()
  return {
    ...target,
    ...primary,
    contexts: contexts.length ? contexts : undefined,
    lemma: primary.lemma || incoming.lemma,
  }
}

function combineHistory(base: ReviewEntry[] = [], extra: ReviewEntry[] = []) {
  if (!extra.length) return base
  const entries = new Map<string, ReviewEntry>()
  for (const entry of [...base, ...extra]) {
    entries.set(JSON.stringify([entry.reviewed, entry.grade, entry.due]), entry)
  }
  return [...entries.values()].sort((a, b) => a.reviewed.getTime() - b.reviewed.getTime())
}

function combineSenses(existing: Word, incoming: Word): Word {
  const joined = appendExamples(existing, incoming)
  // A second capture adds an example. A manual edit may also bring an existing schedule.
  if (!incoming.memory?.repetitions) return joined
  return {
    ...joined,
    memory: existing.memory?.repetitions ? existing.memory : incoming.memory,
    status: existing.status === 'known' || incoming.status === 'known' ? 'known' : 'learning',
    history: combineHistory(existing.history, incoming.history),
  }
}

function freshId(words: Word[], preferred: string) {
  if (!words.some((word) => word.id === preferred)) return preferred
  const ids = new Set(words.map((word) => word.id))
  let candidate = preferred
  let suffix = 1
  while (ids.has(candidate)) candidate = `${preferred}#${++suffix}`
  return candidate
}

export function stillPending(words: Word[], source: Word) {
  return words.some(
    (item) =>
      item.id === source.id &&
      item.explanationLanguage === source.explanationLanguage &&
      item.created === source.created &&
      item.status === 'pending' &&
      sameExample(item, source),
  )
}

export function upsertWord(words: Word[], command: Save): Word[] {
  const { requirePending, ...incoming } = command
  if (requirePending && !stillPending(words, incoming)) return words
  const original = words.find(
    (word) =>
      word.id === incoming.id &&
      word.explanationLanguage === incoming.explanationLanguage &&
      word.created === incoming.created &&
      sameExample(word, incoming),
  )
  if (original && (original.memory?.repetitions ?? 0) > (incoming.memory?.repetitions ?? 0)) return words
  const others = original ? words.filter((w) => w !== original) : words
  const update = original ? appendExamples(incoming, original) : incoming
  // Rating or toggling the same card must not silently combine two previously separate schedules.
  if (original && original.meaning === incoming.meaning && original.lemma === incoming.lemma)
    return [update, ...others]
  const target = findCollection(others, update)?.word
  if (target) {
    const merged = combineSenses(target, update)
    return [merged, ...others.filter((word) => word !== target)]
  }
  return [{ ...update, id: original ? original.id : freshId(others, update.id) }, ...others]
}
