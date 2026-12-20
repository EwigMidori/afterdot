import type { Language } from '../language/courses'
import { t } from '../language/pairs'

export const classics = {
  en: { id: 'alice', title: 'Alice’s Adventures in Wonderland', author: 'Lewis Carroll', chapters: 12 },
  ja: { id: 'botchan', title: '坊っちゃん', author: '夏目漱石', chapters: 11 },
} as const satisfies Record<Language, { id: string; title: string; author: string; chapters: number }>

// Only packaged catalog entries can supply URLs. A restored book's metadata
// must never choose a path or cause a request to a remote host.
export async function readClassic(profile: Language) {
  const { id } = classics[profile]
  const response = await fetch(`./classics/${id}.txt`)
  if (!response.ok || response.headers.get('content-type')?.includes('text/html'))
    throw new Error(t('内置原著缺失，请重新安装应用。', 'The bundled book is missing. Reinstall the app.'))
  const blob = await response.blob()
  if (!blob.size)
    throw new Error(t('内置原著为空，请重新安装应用。', 'The bundled book is empty. Reinstall the app.'))
  return new File([blob], `${id}.txt`, { type: 'text/plain' })
}
