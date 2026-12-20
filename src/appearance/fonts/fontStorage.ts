import type { Language } from '../../language/courses'
import type { StoredFace } from './catalog'

export const notoUrl =
  'https://raw.githubusercontent.com/google/fonts/main/ofl/notoserifjp/NotoSerifJP%5Bwght%5D.ttf'
const cacheName = 'afterdot-reading-fonts-v1'
const maxBytes = 32 * 1024 * 1024

export class FontError extends Error {
  constructor(
    readonly code: 'size' | 'invalid' | 'network' | 'storage',
    options?: ErrorOptions,
  ) {
    super(code, options)
  }
}

function key(profile: Language, face: StoredFace) {
  // Cache.put accepts only HTTP(S) keys. The Apple WebView's document URL
  // uses tauri://localhost. This synthetic key is local and never fetched.
  const origin = location.protocol === 'tauri:' ? 'https://tauri.localhost' : ''
  return `${origin}/__afterdot_fonts__/${profile}/${face}`
}

export async function loadStoredFont(storage: CacheStorage, profile: Language, face: StoredFace) {
  const entry = await storage.match(key(profile, face), { cacheName })
  return entry ? entry.blob() : null
}

export async function downloadNoto(signal: AbortSignal) {
  try {
    const response = await fetch(notoUrl, {
      credentials: 'omit',
      referrerPolicy: 'no-referrer',
      redirect: 'error',
      signal,
      cache: 'no-store',
    })
    if (!response.ok) throw new FontError('network')
    if (Number(response.headers.get('content-length')) > maxBytes) throw new FontError('size')
    return await response.blob()
  } catch (cause) {
    signal.throwIfAborted()
    if (cause instanceof FontError) throw cause
    throw new FontError('network', { cause })
  }
}

export async function installFont(
  storage: CacheStorage,
  profile: Language,
  face: StoredFace,
  file: Blob,
  signal: AbortSignal,
) {
  if (file.size > maxBytes) throw new FontError('size')
  signal.throwIfAborted()
  try {
    // Let the same browser decoder as the reading iframe validate the entire
    // font before replacing a working offline copy.
    const font = new FontFace('Afterdot Check', await file.arrayBuffer())
    await font.load()
  } catch (cause) {
    throw new FontError('invalid', { cause })
  }
  signal.throwIfAborted()
  try {
    const cache = await storage.open(cacheName)
    signal.throwIfAborted()
    await cache.put(key(profile, face), new Response(file))
  } catch (cause) {
    throw new FontError('storage', { cause })
  }
}
