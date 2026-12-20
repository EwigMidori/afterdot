import { gunzipSync, strFromU8 } from 'fflate'
import { z } from 'zod'
import { prepareLevels } from './packed-levels'
import { prepareReadings } from './packed-readings'

globalThis.onmessage = async (event: MessageEvent<unknown>) => {
  try {
    const request = z.object({ url: z.string(), kind: z.enum(['levels', 'readings']) }).parse(event.data)
    const url = new URL(request.url)
    if (url.origin !== globalThis.location.origin) throw new Error('不支持的词表来源')
    const result = await fetch(url)
    if (!result.ok) throw new Error('无法读取词表')
    const compressed = new Uint8Array(await result.arrayBuffer())
    const raw: unknown = JSON.parse(strFromU8(gunzipSync(compressed)))
    const index = await (request.kind === 'levels' ? prepareLevels : prepareReadings)(raw, false)
    globalThis.postMessage(index, {
      transfer: [index.positions.buffer, index.first.buffer, index.longest.buffer],
    })
  } catch {
    // The WebView may allow reading packaged assets only on its main thread.
    globalThis.postMessage(null)
  }
}
