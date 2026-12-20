import { t } from '../../language/pairs'
import { isSentence, type Word } from '../schema'
import { type Grade, grades, type MemoryState, type Scheduler } from './scheduler'

type Capture = Pick<
  Word,
  'id' | 'kind' | 'term' | 'sentence' | 'bookTitle' | 'meaning' | 'translation' | 'lemma' | 'reading'
> &
  Partial<Pick<Word, 'explanationLanguage'>>
const mastery = { minimumSuccesses: 5, stabilityDays: 90 } as const

export function reviewTime(word: Word) {
  return word.status === 'learning' && word.memory ? word.memory.due.getTime() : Infinity
}

export function reviewQueue(words: readonly Word[], now: number, preferred?: string) {
  let nextDue = Infinity
  let remaining = 0
  let current: Word | undefined
  let earliest = Infinity
  for (const word of words) {
    const due = reviewTime(word)
    if (!Number.isFinite(due)) continue
    if (due > now) {
      nextDue = Math.min(nextDue, due)
      continue
    }
    remaining++
    if (due < earliest || (due === earliest && preferred === word.id)) {
      current = word
      earliest = due
    }
  }
  return { current, remaining, nextDue }
}

function dueMemory(word: Word, now: number) {
  if (!word.memory || reviewTime(word) > now || word.status !== 'learning')
    throw new Error(t('词条尚未到期', 'This word is not due yet.'))
  return word.memory
}

function meetsMastery(grade: Grade, memory: MemoryState) {
  return (
    grade !== 'again' &&
    memory.stability >= mastery.stabilityDays &&
    memory.successes >= mastery.minimumSuccesses
  )
}

export function createStudy(
  scheduler: Scheduler,
  clock: () => number,
  language: Word['explanationLanguage'] = 'zh-Hans',
) {
  function newWord(data: Capture, now = clock()): Word {
    const meaning = data.meaning.trim()
    const { id, term, lemma, reading, bookTitle, sentence, translation } = data
    const word = {
      id,
      kind: data.kind,
      explanationLanguage: data.explanationLanguage ?? language,
      term: term.trim(),
      lemma,
      reading,
      bookTitle,
      sentence,
      translation: isSentence(data) && meaning ? meaning : translation,
      meaning,
      created: now,
    }
    return meaning
      ? { ...word, status: 'learning', memory: scheduler.create(new Date(now)) }
      : { ...word, status: 'pending' }
  }

  function defineWord(word: Word, definition: string, now = clock()): Word {
    const meaning = definition.trim()
    if (!meaning) throw new Error(t('请输入释义', 'Enter a definition.'))
    const edited = { ...word, meaning, translation: isSentence(word) ? meaning : word.translation }
    if (word.status === 'known') return edited
    return { ...edited, status: 'learning', memory: word.memory ?? scheduler.create(new Date(now)) }
  }

  function completePending(source: Word, answer: Word, now = clock()): Word & { requirePending: true } {
    if (
      source.status !== 'pending' ||
      isSentence(source) !== isSentence(answer) ||
      source.explanationLanguage !== answer.explanationLanguage ||
      !answer.meaning.trim()
    )
      throw new Error(t('该词条缺少可用的语境释义', 'No matching definition in context is available.'))
    const next = defineWord(
      {
        ...source,
        lemma: answer.lemma || source.lemma,
        reading: answer.reading || source.reading,
        translation: source.translation || answer.translation,
      },
      answer.meaning,
      now,
    )
    return { ...next, requirePending: true }
  }

  function toggleKnown(word: Word, now = clock()): Word {
    if (word.status !== 'known') return { ...word, status: 'known' }
    if (!word.meaning.trim()) return { ...word, status: 'pending' }
    return { ...word, status: 'learning', memory: word.memory ?? scheduler.create(new Date(now)) }
  }

  function preview(word: Word, now: number, automatic = false) {
    const options = scheduler.preview(dueMemory(word, now), new Date(now))
    return grades.map((grade) => ({
      grade,
      mastered: automatic && meetsMastery(grade, options[grade]),
      delay: options[grade].due.getTime() - now,
    }))
  }

  function rate(word: Word, grade: Grade, now = clock(), automatic = false): Word {
    const reviewed = new Date(now)
    const memory = scheduler.apply(dueMemory(word, now), grade, reviewed)
    const entry = { grade, reviewed, due: memory.due, stability: memory.stability }
    const mastered = automatic && meetsMastery(grade, memory)
    return {
      ...word,
      memory,
      history: [...(word.history ?? []), entry],
      status: mastered ? 'known' : 'learning',
    }
  }

  return { newWord, defineWord, completePending, toggleKnown, preview, rate }
}
