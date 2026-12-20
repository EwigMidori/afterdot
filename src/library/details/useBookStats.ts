import { useQuery } from '@tanstack/react-query'
import { t } from '../../language/pairs'
import { type Book, readFile } from '../data'

class EstimateError extends Error {
  constructor(
    readonly bytes: number,
    cause: unknown,
  ) {
    super(t('无法统计正文', 'Could not count text'), { cause })
  }
}

export function useBookStats(book: Book) {
  const result = useQuery({
    queryKey: ['book-stats', book.profile, book.id, book.format, book.edition],
    queryFn: async ({ signal }) => {
      const file = await readFile(book, signal)
      try {
        const { measure } = await import('./measure')
        const stats = await measure(file, book, signal)
        return { ...stats, bytes: file.size }
      } catch (cause) {
        signal.throwIfAborted()
        throw new EstimateError(file.size, cause)
      }
    },
    staleTime: 120_000,
    gcTime: 120_000,
  })
  return {
    data: result.data,
    bytes: result.data?.bytes ?? (result.error instanceof EstimateError ? result.error.bytes : undefined),
    pending: result.isPending,
    retry: result.isError ? () => void result.refetch() : undefined,
  }
}
