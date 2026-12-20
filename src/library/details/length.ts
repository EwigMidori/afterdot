import type { Language } from '../../language/courses'
import { latin } from '../../language/lib/word-pattern'
import { explanationLanguage } from '../../language/pairs'

export function textLength(text: string, profile: Language) {
  const unit = profile === 'en' ? latin : /[\p{L}\p{N}]/gu
  let count = 0
  for (const _ of text.matchAll(unit)) count++
  return count
}

export function formatSize(bytes: number) {
  if (bytes < 1024) return `${bytes} B`
  const mb = bytes >= 1024 * 1024
  const size = bytes / (mb ? 1024 * 1024 : 1024)
  return (
    size.toLocaleString(explanationLanguage() === 'en' ? 'en-US' : 'zh-CN', { maximumFractionDigits: 1 }) +
    (mb ? ' MB' : ' KB')
  )
}
