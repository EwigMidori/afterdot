import { t } from '../language/pairs'
import { InvalidBook } from '../library/data'
import { MissingBook, type ShelfAccess } from '../library/shelfEdit'
import { type Completion, type Ready, receiver, type Ticket } from './receiver'

interface Request {
  ticket: Ticket
  signal: AbortSignal
  job: Ready
  shelf: ShelfAccess
}

async function answer({ ticket, signal, job, shelf }: Request): Promise<Completion> {
  const { operation, request } = job
  signal.throwIfAborted()
  if (operation.kind === 'shelf')
    return {
      kind: 'listed',
      profile: shelf.profile,
      books: shelf.books
        .filter((book) => book.profile === shelf.profile)
        .map(({ id, title, author, format, progress }) => ({ id, title, author, format, progress })),
    }
  const change =
    operation.kind === 'upload'
      ? { kind: 'upload' as const, file: await receiver.file(ticket.sessionId, request, operation, signal) }
      : operation
  signal.throwIfAborted()
  try {
    await shelf.apply(change, signal)
    return { kind: 'saved' }
  } catch (cause) {
    signal.throwIfAborted()
    if (cause instanceof MissingBook) return { kind: 'missing' }
    if (cause instanceof InvalidBook) return { kind: 'invalid' }
    return { kind: 'storage' }
  }
}

export async function processRequest(input: Request) {
  const result = await answer(input)
  input.signal.throwIfAborted()
  await receiver.finish(input.ticket.sessionId, input.job.request, result)
  if (result.kind === 'listed') return
  if (result.kind === 'invalid') return t('文件格式有误', 'Invalid file format')
  if (result.kind === 'storage') return t('保存失败', 'Could not save')
  if (result.kind === 'missing') return t('书籍已移除', 'Book removed')
  const { operation } = input.job
  if (operation.kind === 'upload') return t(`已导入 ${operation.name}`, `Imported ${operation.name}`)
  return operation.kind === 'rename' ? t('已更新书名', 'Title updated') : t('已移除书籍', 'Book removed')
}
