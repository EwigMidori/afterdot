import { z } from 'zod'

export const languages = z.enum(['en', 'ja'])
export type Language = z.infer<typeof languages>
export const courses = {
  en: { label: '英语', localName: 'English', levels: ['初中', '高中', '四级', '六级', '进阶'] },
  ja: { label: '日语', localName: '日本語', levels: ['N5', 'N4', 'N3', 'N2', 'N1'] },
} satisfies Record<Language, { label: string; localName: string; levels: string[] }>
const courseSettings = z.object({
  level: z.int().min(1).max(5).catch(3),
  automatic: z.boolean().catch(false),
})
const initial = { level: 3, automatic: false }
export const studySettings = z
  .object({
    en: courseSettings.catch(initial),
    ja: courseSettings.catch(initial),
  })
  .catch({ en: initial, ja: initial })
export function normalizeTerm(text: string) {
  return text.normalize('NFKC').trim().toLowerCase().replace(/[‘’]/g, "'").replace(/\s+/gu, ' ')
}
