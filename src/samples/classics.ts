import type { Language } from '../language/courses'
import { t } from '../language/pairs'

export interface ClassicEntry {
  id: string
  title: string
  author: string
  chapters: number
}

export const classicsByProfile = {
  en: [
    { id: 'alice', title: 'Alice’s Adventures in Wonderland', author: 'Lewis Carroll', chapters: 12 },
    {
      id: 'jekyll',
      title: 'The Strange Case of Dr. Jekyll and Mr. Hyde',
      author: 'Robert Louis Stevenson',
      chapters: 10,
    },
  ],
  ja: [
    { id: 'botchan', title: '坊っちゃん', author: '夏目漱石', chapters: 11 },
    { id: 'ginga', title: '銀河鉄道の夜', author: '宮沢賢治', chapters: 9 },
  ],
} as const satisfies Record<Language, readonly ClassicEntry[]>

// Primary guide classic for each language profile.
export const classics = {
  en: classicsByProfile.en[0],
  ja: classicsByProfile.ja[0],
} as const satisfies Record<Language, ClassicEntry>

export function findClassic(profile: Language, bookId: string): ClassicEntry | undefined {
  return classicsByProfile[profile].find((entry) => entry.id === bookId)
}

// Only packaged catalog entries can supply URLs. A restored book's metadata
// must never choose a path or cause a request to a remote host.
export async function readClassic(profile: Language, bookId?: string) {
  const entry = bookId ? findClassic(profile, bookId) : classics[profile]
  if (!entry)
    throw new Error(t('未知的内置原著，请重新安装应用。', 'Unknown bundled book. Reinstall the app.'))
  const { id } = entry
  const response = await fetch(`./classics/${id}.txt`)
  if (!response.ok || response.headers.get('content-type')?.includes('text/html'))
    throw new Error(t('内置原著缺失，请重新安装应用。', 'The bundled book is missing. Reinstall the app.'))
  const blob = await response.blob()
  if (!blob.size)
    throw new Error(t('内置原著为空，请重新安装应用。', 'The bundled book is empty. Reinstall the app.'))
  return new File([blob], `${id}.txt`, { type: 'text/plain' })
}
