import { invoke } from '@tauri-apps/api/core'
import { z } from 'zod'
import { bookFormat, bookMime } from '../engine/formats'
import type { Language } from '../language/courses'
import type { Book } from '../library/data'

const maxBook = 32 * 1024 * 1024
const chunkLimit = 512 * 1024
const id = z
  .string()
  .regex(/^[a-f0-9]{16}$/)
  .brand<'WifiSession'>()
const ticketSchema = z.object({
  sessionId: id,
  address: z.string().regex(/^http:\/\/(?:10\.|172\.(?:1[6-9]|2[0-9]|3[01])\.|192\.168\.)[\d.]+:\d{1,5}$/),
  code: z.string().regex(/^\d{6}$/),
})
const bookId = z.string().regex(/^[a-zA-Z0-9_-]{1,128}$/)
const operation = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('shelf') }),
  z.object({
    kind: z.literal('upload'),
    name: z
      .string()
      .max(240)
      .refine((value) => bookFormat(value) !== undefined),
    size: z.int().positive().max(maxBook),
  }),
  z.object({ kind: z.literal('rename'), id: bookId, title: z.string().trim().min(1).max(240) }),
  z.object({ kind: z.literal('remove'), id: bookId }),
])
const statusSchema = z.discriminatedUnion('stage', [
  z.object({ stage: z.literal('waiting'), seconds: z.int().positive().max(900) }),
  z.object({ stage: z.literal('receiving') }),
  z.object({ stage: z.literal('ready'), request: z.int().positive(), operation }),
])

const binary = z.union([
  z.instanceof(ArrayBuffer),
  z.instanceof(Uint8Array).transform((data) => Uint8Array.from(data).buffer),
  z
    .array(z.int().min(0).max(255))
    .max(chunkLimit)
    .transform((data) => Uint8Array.from(data).buffer),
])

export type Ticket = z.output<typeof ticketSchema>
export type Status = z.output<typeof statusSchema>
type SessionId = z.output<typeof id>
export type Ready = Extract<Status, { stage: 'ready' }>

const code = z.enum(['offline', 'route', 'bind', 'locked', 'expired', 'no_file'])
const errors = {
  offline: '请连接有私网地址的 Wi-Fi 或以太网。',
  route: '未找到可用的局域网连接，请检查网络。',
  bind: '接收端口打开失败，请检查网络权限。',
  locked: '接收码错误次数过多，已停止接收。',
  expired: '本次接收已结束。',
  no_file: '书籍已失效，请重新接收。',
} satisfies Record<z.output<typeof code>, string>
const failure = z.object({ kind: code })

export function errorMessage(error: unknown) {
  const result = failure.safeParse(error)
  if (result.success) return errors[result.data.kind]
  return '传书失败，请确认两台设备在同一网络后重新接收。'
}

async function file(
  sessionId: SessionId,
  request: number,
  details: Extract<Ready['operation'], { kind: 'upload' }>,
  signal: AbortSignal,
) {
  const format = bookFormat(details.name)
  if (!format) throw new Error('请选择支持的书籍格式。')
  const chunks: Blob[] = []
  for (let offset = 0; offset < details.size; ) {
    signal.throwIfAborted()
    const part = binary.parse(await invoke<unknown>('wifi_read', { sessionId, request, offset }))
    if (part.byteLength !== Math.min(chunkLimit, details.size - offset))
      throw new Error('Invalid transfer length')
    chunks.push(new Blob([part]))
    offset += part.byteLength
  }
  return new File(chunks, details.name, { type: bookMime(format) })
}

export type Completion =
  | {
      kind: 'listed'
      profile: Language
      books: Pick<Book, 'id' | 'title' | 'author' | 'format' | 'progress'>[]
    }
  | { kind: 'saved' | 'missing' | 'storage' | 'invalid' }

export const receiver = {
  start: async () => ticketSchema.parse(await invoke<unknown>('wifi_start')),
  poll: async (sessionId: SessionId) => statusSchema.parse(await invoke<unknown>('wifi_poll', { sessionId })),
  stop: (sessionId: SessionId) => invoke<void>('wifi_stop', { sessionId }),
  finish: (sessionId: SessionId, request: number, result: Completion) =>
    invoke<void>('wifi_finish', { sessionId, request, result }),
  file,
}
