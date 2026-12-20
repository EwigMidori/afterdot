import { Bookmark, ChevronLeft, Search, X } from 'lucide-react'
import { useMemo, useRef, useState } from 'react'
import { Dialog } from '../../components/ui/Dialog'
import type { ContentsEntry } from '../../engine/book'
import type { ReaderLocation, ReaderSession } from '../../engine/reader'
import { t } from '../../language/pairs'
import type { Book } from '../../library/data'
import { chapterRows } from '../lib/chapterRows'
import { ChapterList } from './ChapterList'
import './navigation.css'

interface Props {
  book: Book
  session: ReaderSession
  position: ReaderLocation
  close: () => void
  jump: (value: string | number) => void
}
export function Contents({ book, session, position, close, jump }: Props) {
  const [query, setQuery] = useState('')
  const [bookmarks, setBookmarks] = useState(false)
  const [collapsed, setCollapsed] = useState(() => new Set<ContentsEntry>())
  const input = useRef<HTMLInputElement>(null)
  const rows = useMemo(
    () => chapterRows(session.outline, book.title, collapsed, query),
    [session.outline, book.title, collapsed, query],
  )
  const toggle = (entry: ContentsEntry) => {
    const next = new Set(collapsed)
    if (!next.delete(entry)) next.add(entry)
    setCollapsed(next)
  }
  const searchable = session.toc.length > 24
  return (
    <Dialog title={t('目录与书签', 'Contents and bookmarks')} close={close}>
      {(searchable || book.bookmarks.length > 0) && (
        <div className="chapter-actions" data-searchable={searchable}>
          {searchable && !bookmarks && (
            <div className="chapter-search">
              <Search size={17} aria-hidden />
              <input
                ref={input}
                type="search"
                aria-label={t('搜索目录', 'Search contents')}
                placeholder={t('搜索目录', 'Search contents')}
                value={query}
                onChange={(event) => setQuery(event.currentTarget.value)}
              />
              {query && (
                <button
                  type="button"
                  aria-label={t('清空目录搜索', 'Clear search')}
                  onClick={() => {
                    setQuery('')
                    input.current?.focus()
                  }}
                >
                  <X size={17} aria-hidden />
                </button>
              )}
            </div>
          )}
          {bookmarks ? (
            <button type="button" onClick={() => setBookmarks(false)}>
              <ChevronLeft size={17} aria-hidden />
              {t('返回目录', 'Back to contents')}
            </button>
          ) : (
            book.bookmarks.length > 0 && (
              <button type="button" onClick={() => setBookmarks(true)}>
                <Bookmark size={17} aria-hidden />
                {t('书签', 'Bookmarks')} {book.bookmarks.length}
              </button>
            )
          )}
        </div>
      )}
      {bookmarks ? (
        <div className="chapters">
          {book.bookmarks.map((item) => (
            <button type="button" key={item.cfi} onClick={() => jump(item.cfi)}>
              <Bookmark size={16} aria-hidden />
              {item.chapter && item.chapter !== '正文' ? item.chapter : book.title}
              <small>{Math.round(item.progress * 100)}%</small>
            </button>
          ))}
        </div>
      ) : (
        <ChapterList rows={rows} query={query} current={position.href} toggle={toggle} jump={jump} />
      )}
    </Dialog>
  )
}
