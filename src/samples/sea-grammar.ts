import { explanationLanguage } from '../language/pairs'
import { englishNotes } from './sea/grammar/english'
import { lateNotes } from './sea/grammar/late'
import { tableNotes } from './sea/grammar/table'
import { wrongSeaNotes } from './sea/grammar/wrong-sea'

export const seaGrammar: ReadonlyMap<string, string> =
  explanationLanguage() === 'en' ? englishNotes : new Map([...wrongSeaNotes, ...tableNotes, ...lateNotes])
