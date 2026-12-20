import { lateNotes } from './sea/grammar/late'
import { tableNotes } from './sea/grammar/table'
import { wrongSeaNotes } from './sea/grammar/wrong-sea'

export const seaGrammar: ReadonlyMap<string, string> = new Map([
  ...wrongSeaNotes,
  ...tableNotes,
  ...lateNotes,
])
