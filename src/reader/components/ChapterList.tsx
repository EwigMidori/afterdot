import { useVirtualizer } from '@tanstack/react-virtual'
import { BookOpen, ChevronDown, ChevronRight } from 'lucide-react'
import { useCallback, useLayoutEffect, useMemo, useRef } from 'react'
import type { ContentsEntry } from '../../engine/book'
import { t } from '../../language/pairs'
import type { ChapterRow } from '../lib/chapterRows'

interface Props {
  rows: ChapterRow[]
  current?: string
  query: string
  toggle: (entry: ContentsEntry) => void
  jump: (href: string) => void
}

export function ChapterList({ rows, current, query, toggle, jump }: Props) {
  const viewport = useRef<HTMLDivElement>(null)
  const large = rows.length > 96
  const virtual = useVirtualizer({
    enabled: large,
    count: rows.length,
    getItemKey: useCallback((index: number) => rows[index].key, [rows]),
    getScrollElement: () => viewport.current,
    estimateSize: () => 48,
    overscan: 6,
  })
  const index = useMemo(() => (current ? rows.findIndex((row) => row.href === current) : -1), [rows, current])
  const last = useRef<{ current?: string; query: string } | null>(null)
  useLayoutEffect(() => {
    if (last.current?.current === current && last.current?.query === query) return
    const el = viewport.current
    const view = el?.ownerDocument.defaultView
    if (!el || !view) return
    // The enclosing dialog becomes visible in the parent's layout effect.
    const frame = view.requestAnimationFrame(() => {
      last.current = { current, query }
      if (large) virtual.scrollToIndex(query || index < 0 ? 0 : index, { align: query ? 'start' : 'center' })
      else if (query || index < 0) el.scrollTop = 0
      else el.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' })
    })
    return () => view.cancelAnimationFrame(frame)
  }, [current, index, large, query, virtual])

  const renderRow = (row: ChapterRow) => {
    const Chevron = row.expanded ? ChevronDown : ChevronRight
    const active = row.href === current
    return (
      <div
        className="chapter-row"
        data-parent={row.expanded !== undefined || undefined}
        style={{ paddingInlineStart: Math.min(row.depth, 5) * 14 }}
      >
        {row.href && (
          <button type="button" aria-current={active ? 'location' : undefined} onClick={() => jump(row.href)}>
            <span>
              {row.label}
              {row.context && <small>{row.context}</small>}
            </span>
            {active && <BookOpen size={17} aria-hidden />}
          </button>
        )}
        {row.expanded !== undefined && (
          <button
            type="button"
            aria-expanded={row.expanded}
            aria-label={
              row.href
                ? `${row.expanded ? t('收起', 'Collapse') : t('展开', 'Expand')} ${row.label}`
                : undefined
            }
            onClick={() => toggle(row.entry)}
          >
            {!row.href && row.label}
            <Chevron size={17} aria-hidden />
          </button>
        )}
      </div>
    )
  }
  return (
    <div className="chapters" ref={viewport}>
      {!rows.length && <p role="status">{t('没有匹配的章节', 'No matching chapters')}</p>}
      {large ? (
        <div className="chapter-window" style={{ height: virtual.getTotalSize() }}>
          {virtual.getVirtualItems().map((item) => (
            <div
              key={item.key}
              data-index={item.index}
              ref={virtual.measureElement}
              style={{ transform: `translateY(${item.start}px)` }}
            >
              {renderRow(rows[item.index])}
            </div>
          ))}
        </div>
      ) : (
        rows.map((row) => <div key={row.key}>{renderRow(row)}</div>)
      )}
    </div>
  )
}
