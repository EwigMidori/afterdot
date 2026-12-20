import type { Language } from '../courses'
import { languageProfile } from '../profile'
import { levelIndex, packedLevels, prepareLevels } from './packed-levels'
import { packedReadings, prepareReadings, readingIndex } from './packed-readings'
import type { AssetReader } from './resources'

async function backgroundIndex<T>(
  url: URL,
  kind: 'levels' | 'readings',
  decode: (raw: unknown) => T,
): Promise<T> {
  const worker = new Worker(new URL('./level-worker.ts', import.meta.url), { type: 'module' })
  let timer: number | undefined
  try {
    return await new Promise<T>((resolve, reject) => {
      const fail = () => reject(new Error('无法在后台加载词表'))
      timer = window.setTimeout(fail, 4_000)
      worker.onerror = (event) => {
        event.preventDefault()
        fail()
      }
      worker.onmessageerror = fail
      worker.onmessage = (event: MessageEvent<unknown>) => {
        try {
          resolve(decode(event.data))
        } catch {
          fail()
        }
      }
      worker.postMessage({ url: url.href, kind })
    })
  } finally {
    window.clearTimeout(timer)
    worker.terminate()
  }
}

export async function loadLevels(language: Language, read: AssetReader, background: boolean) {
  const local = async () => levelIndex(await prepareLevels(await read(language, 'levels'), true))
  if (!background || typeof Worker === 'undefined') return local()
  const url = new URL(languageProfile(language).assetPath('levels'), document.baseURI)
  return backgroundIndex(url, 'levels', (raw) => levelIndex(packedLevels.parse(raw))).catch(local)
}

export async function loadReadings(read: AssetReader, background: boolean) {
  const local = async () => readingIndex(await prepareReadings(await read('ja', 'readings'), true))
  if (!background || typeof Worker === 'undefined') return local()
  const url = new URL(languageProfile('ja').assetPath('readings'), document.baseURI)
  return backgroundIndex(url, 'readings', (raw) => readingIndex(packedReadings.parse(raw))).catch(local)
}
