import { z } from 'zod'
import { languages } from '../language/courses'
import { explanationLanguages, supportsPair } from '../language/pairs'

const taskSchema = z.enum(['word', 'sentence', 'grammar'])
type StudyTask = z.infer<typeof taskSchema>

const bounded = (max: number) =>
  z
    .string()
    .max(max * 2)
    .refine((value) => !value.includes('\0') && Array.from(value).length <= max)
const nonempty = (max: number) => bounded(max).refine((value) => Boolean(value.trim()))

export const contextSchema = z
  .strictObject({
    language: languages,
    explanationLanguage: explanationLanguages.default('zh-Hans'),
    task: taskSchema,
    text: nonempty(1800),
    sentence: nonempty(1800),
    paragraph: bounded(2200),
  })
  .refine(({ language, explanationLanguage }) => supportsPair(explanationLanguage, language))
  .refine(({ task, text, sentence }) =>
    task === 'word' ? Array.from(text).length <= 320 && sentence.includes(text) : text === sentence,
  )

const pairSchema = z.strictObject({
  source: nonempty(160),
  target: nonempty(160),
  lemma: nonempty(160),
  gloss: nonempty(160),
  reading: bounded(120),
})
const skeletonSpanSchema = z
  .strictObject({
    role: z.enum(['trunk', 'clause', 'modifier']),
    text: nonempty(600),
    start: z.int().nonnegative(),
    end: z.int().positive(),
  })
  .refine((span) => span.end > span.start)
export const resultSchema = z.strictObject({
  lemma: bounded(160),
  pronunciation: bounded(120),
  gloss: bounded(160),
  translation: bounded(2300),
  explanation: bounded(1400),
  pairs: z.array(pairSchema).max(8),
  skeleton: z.array(skeletonSpanSchema).max(12).optional(),
  reference: bounded(240).optional(),
})
type StudyResult = z.infer<typeof resultSchema>
export type StudyPair = z.infer<typeof pairSchema>
export type SkeletonSpan = z.infer<typeof skeletonSpanSchema>

export function hasAnswer(task: StudyTask, result: StudyResult) {
  return Boolean(
    { word: result.gloss, sentence: result.translation, grammar: result.explanation }[task].trim(),
  )
}

export const studyRecord = z
  .strictObject({
    context: contextSchema,
    result: resultSchema,
  })
  .refine(({ context, result }) => hasAnswer(context.task, result))
