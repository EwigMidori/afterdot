import { z } from 'zod'
import type { Language } from './courses'

export const explanationLanguages = z.enum(['zh-Hans', 'en'])
export type ExplanationLanguage = z.infer<typeof explanationLanguages>

export function supportsPair(explanation: ExplanationLanguage, language: Language): boolean {
  return explanation === 'zh-Hans'
    ? language === 'en' || language === 'ja'
    : explanation === 'en' && language === 'ja'
}

// Course labels are initialized at import time. A language change starts a new document.
function initialLanguage(): ExplanationLanguage {
  if (typeof window === 'undefined') return 'zh-Hans'
  try {
    const saved = window.localStorage.getItem('prefs')
    if (!saved) return 'zh-Hans'
    const prefs = z
      .object({ explanationLanguage: explanationLanguages, profile: z.enum(['en', 'ja']) })
      .safeParse(JSON.parse(saved))
    if (prefs.success && supportsPair(prefs.data.explanationLanguage, prefs.data.profile))
      return prefs.data.explanationLanguage
  } catch {
    // First launch, legacy preferences or unavailable browser storage.
    return 'zh-Hans'
  }
  return 'zh-Hans'
}

const current = initialLanguage()

export function explanationLanguage(): ExplanationLanguage {
  return current
}

export function t(zh: string, en: string): string {
  return current === 'en' ? en : zh
}
