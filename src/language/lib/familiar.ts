import type { Language } from '../courses'
import { languageProfile } from '../profile'
import type { LevelIndex } from './resources'

const capacity = 30_000
const sourceLimit = 2 * 1024 * 1024

export class ListError extends Error {}

export async function readFamiliarFile(file: File) {
  if (file.size > sourceLimit) throw new ListError('请选择 2 MB 以内的 TXT 文件')
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch (cause) {
    throw new ListError('请将熟词表保存为 UTF-8 文本文件后再导入', { cause })
  }
}

export async function mergeFamiliar(
  text: string,
  profile: Language,
  levels: LevelIndex,
  previous: readonly string[],
) {
  if (text.length > sourceLimit) throw new ListError('请分批导入，每次最多 2 MB')
  const combined = new Set(previous)
  const course = languageProfile(profile)
  let accepted = 0
  let skipped = 0
  let start = performance.now()
  for (const match of text.matchAll(/[^\r\n,，;；、\t]+/gu)) {
    if ((accepted + skipped) % 512 === 0 && performance.now() - start >= 6) {
      await new Promise<void>((resolve) => setTimeout(resolve, 0))
      start = performance.now()
    }
    const key = course.normalizeTerm(match[0])
    if (!key) continue
    const lemma = levels.get(key)?.lemma ?? key
    if (!course.accepts(lemma)) {
      skipped++
      continue
    }
    combined.add(lemma)
    accepted++
    if (combined.size > capacity) throw new ListError('当前语言最多可保存 30,000 个熟词，请精简词表后重试')
  }
  if (!accepted) throw new ListError('未找到匹配当前语言的词语，请检查词表内容')
  return { entries: Array.from(combined), added: combined.size - previous.length, skipped }
}
