import { ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight } from 'lucide-react'
import { t } from '../../language/pairs'

interface Props {
  page: number
  count: number
  label: string
  move: (page: number) => void
}
export function ListPages({ page, count, label, move }: Props) {
  if (count <= 1) return null
  return (
    <nav className="word-pages" aria-label={label}>
      {count > 4 && (
        <button
          type="button"
          className="icon"
          aria-label={t('第一页', 'First page')}
          onClick={() => move(0)}
          disabled={page === 0}
        >
          <ChevronsLeft />
        </button>
      )}
      <button
        type="button"
        className="icon"
        aria-label={t('上一页', 'Previous page')}
        disabled={page === 0}
        onClick={() => move(page - 1)}
      >
        <ChevronLeft />
      </button>
      <span aria-live="polite">
        {page + 1} / {count}
      </span>
      <button
        type="button"
        className="icon"
        aria-label={t('下一页', 'Next page')}
        disabled={page >= count - 1}
        onClick={() => move(page + 1)}
      >
        <ChevronRight />
      </button>
      {count > 4 && (
        <button
          type="button"
          className="icon"
          aria-label={t('最后一页', 'Last page')}
          disabled={page >= count - 1}
          onClick={() => move(count - 1)}
        >
          <ChevronsRight />
        </button>
      )}
    </nav>
  )
}
