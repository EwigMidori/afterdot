import type { Language } from '../courses'
import { t } from '../pairs'
import { languageProfile } from '../profile'
import type { LevelIndex } from './resources'

const capacity = 30_000
const sourceLimit = 2 * 1024 * 1024

export class ListError extends Error {}

export async function readFamiliarFile(file: File) {
  if (file.size > sourceLimit)
    throw new ListError(t('请选择 2 MB 以内的 TXT 文件', 'Choose a TXT file up to 2 MB.'))
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(await file.arrayBuffer())
  } catch (cause) {
    throw new ListError(
      t('请将熟词表保存为 UTF-8 文本文件后再导入', 'Save the list as a UTF-8 text file and try again.'),
      { cause },
    )
  }
}

export async function mergeFamiliar(
  text: string,
  profile: Language,
  levels: LevelIndex,
  previous: readonly string[],
) {
  if (text.length > sourceLimit)
    throw new ListError(t('请分批导入，每次最多 2 MB', 'Split the list into batches of up to 2 MB.'))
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
    if (combined.size > capacity)
      throw new ListError(
        t(
          '当前语言最多可保存 30,000 个熟词，请精简词表后重试',
          'The limit is 30,000 known words per language. Shorten the list and try again.',
        ),
      )
  }
  if (!accepted)
    throw new ListError(
      t(
        '未找到匹配当前语言的词语，请检查词表内容',
        'No words matched the selected language. Check your list.',
      ),
    )
  return { entries: Array.from(combined), added: combined.size - previous.length, skipped }
}
