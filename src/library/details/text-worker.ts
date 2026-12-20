import { z } from 'zod'
import { languages } from '../../language/courses'
import { plainTextStats } from './plainText'

const request = z.object({ file: z.instanceof(File), profile: languages })
globalThis.onmessage = async (event: MessageEvent<unknown>) => {
  try {
    const { file, profile } = request.parse(event.data)
    globalThis.postMessage(await plainTextStats(file, profile))
  } catch {
    globalThis.postMessage(null)
  }
}
