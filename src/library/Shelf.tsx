import { AlertCircle, ChevronDown, Ellipsis, LayoutGrid, Plus, Search, X } from 'lucide-react'
import { type TouchEvent, useRef, useState } from 'react'
import type { SettingsProps } from '../appearance/Appearance'
import { useShelfRefresh } from '../extensions/host'
import { courses } from '../language/courses'
import { t } from '../language/pairs'
import { classics } from '../samples/classics'
import { BookActions } from './BookActions'
import type { Book } from './data'
import { ImportDialog } from './ImportDialog'
import { ShelfLayout } from './ShelfLayout'
import type { ShelfAccess } from './shelfEdit'
import { sortBooks } from './shelfSort'
import './shelf.css'

const PULL_THRESHOLD = 56
const PULL_LOCK_PX = 8

function readScrollTop(node: HTMLElement | null): number {
  let current: HTMLElement | null = node?.parentElement ?? null
  while (current) {
    if (current.scrollTop > 0) return current.scrollTop
    if (current.classList.contains('tab-page')) break
    current = current.parentElement
  }
  return Math.max(window.scrollY || 0, document.documentElement?.scrollTop || 0)
}

interface ShelfProps extends SettingsProps {
  editShelf: ShelfAccess['apply']
  switchLanguage: () => void
  books: Book[]
  open: (book: Book) => void
  add: (file: File) => Promise<void>
  remove: (book: Book) => void
  restoreClassic: () => void
}
export function Shelf({
  editShelf,
  switchLanguage,
  books,
  open,
  add,
  remove,
  restoreClassic,
  prefs,
  change,
}: ShelfProps) {
  const [layout, setLayout] = useState(false)
  const [importing, setImporting] = useState(false)
  const [search, setSearch] = useState<string | null>(null)
  const [selected, setSelected] = useState<Book | null>(null)
  const [pullRaw, setPullRaw] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const gesture = useRef({ tracking: false, locked: false, startX: 0, startY: 0, raw: 0 })
  const refresh = useShelfRefresh({ prefs, change })
  const canPull =
    Boolean(refresh?.active) &&
    refresh?.status !== 'working' &&
    search === null &&
    !selected &&
    !layout &&
    !importing

  const resetPull = () => {
    gesture.current = { tracking: false, locked: false, startX: 0, startY: 0, raw: 0 }
    setPullRaw(0)
  }

  const onTouchStart = (event: TouchEvent<HTMLDivElement>) => {
    if (!canPull || event.touches.length !== 1 || readScrollTop(rootRef.current) > 0) return
    const touch = event.touches[0]
    gesture.current = {
      tracking: true,
      locked: false,
      startX: touch.clientX,
      startY: touch.clientY,
      raw: 0,
    }
  }

  const onTouchMove = (event: TouchEvent<HTMLDivElement>) => {
    const state = gesture.current
    if (!state.tracking || !canPull || event.touches.length !== 1 || readScrollTop(rootRef.current) > 0) {
      if (state.tracking) resetPull()
      return
    }
    const touch = event.touches[0]
    const dx = touch.clientX - state.startX
    const dy = touch.clientY - state.startY
    if (!state.locked) {
      if (dy <= 0 || Math.abs(dx) > Math.abs(dy)) {
        resetPull()
        return
      }
      if (dy < PULL_LOCK_PX || dy <= Math.abs(dx) * 1.2) return
      state.locked = true
    }
    const next = Math.max(0, dy)
    state.raw = next
    setPullRaw(next)
  }

  const onTouchEnd = () => {
    const state = gesture.current
    const shouldTrigger =
      state.locked && state.raw >= PULL_THRESHOLD && canPull && readScrollTop(rootRef.current) <= 0
    resetPull()
    if (shouldTrigger) refresh?.trigger()
  }

  const match = (search ?? '').trim().toLocaleLowerCase()
  const sorted = sortBooks(books, prefs.shelfSort ?? 'recent')
  const visible = sorted.filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(match))
  const list = prefs.mode === 'list'
  const showWorking = Boolean(refresh?.active && refresh.status === 'working')
  const showPull = Boolean(refresh?.active && !showWorking && pullRaw > 0)
  const showError = Boolean(refresh?.active && refresh.status === 'error' && refresh.message)
  const pullProgress = Math.min(100, Math.round((pullRaw / PULL_THRESHOLD) * 100))
  const pullDamped = Math.round(44 * (1 - Math.exp(-pullRaw / 80)))
  const pullReady = pullRaw >= PULL_THRESHOLD
  return (
    <div
      ref={rootRef}
      className="shelf-root"
      onTouchStart={onTouchStart}
      onTouchMove={onTouchMove}
      onTouchEnd={onTouchEnd}
      onTouchCancel={resetPull}
    >
      {showWorking ? (
        <div
          className="shelf-refresh-bar"
          data-shelf-refresh-bar=""
          data-state="working"
          role="progressbar"
          aria-label={refresh?.label ?? t('正在刷新', 'Refreshing')}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={refresh?.percent}
        >
          <span
            className="shelf-refresh-bar-fill"
            data-indeterminate={refresh?.percent === undefined ? 'true' : undefined}
            style={
              refresh?.percent !== undefined
                ? { width: `${Math.max(8, Math.min(100, refresh.percent))}%` }
                : undefined
            }
          />
        </div>
      ) : (
        (showPull || showError) && (
          <div
            className="shelf-refresh-bar"
            data-shelf-refresh-bar=""
            data-state={showPull ? 'pulling' : 'error'}
            aria-hidden="true"
          >
            <span
              className="shelf-refresh-bar-fill"
              style={showPull ? { width: `${pullProgress}%` } : undefined}
            />
          </div>
        )
      )}
      {showPull && (
        <div
          className="shelf-refresh-pull"
          data-ready={pullReady ? 'true' : undefined}
          style={{ transform: `translate(-50%, ${pullDamped}px)`, opacity: Math.min(1, pullRaw / 28) }}
          aria-live="polite"
        >
          {pullReady
            ? (refresh?.releaseLabel ?? t('松开刷新', 'Release to refresh'))
            : (refresh?.pullLabel ?? t('下拉刷新', 'Pull to refresh'))}
        </div>
      )}
      {showError && refresh?.message && (
        <button
          type="button"
          className="shelf-refresh-error"
          onClick={refresh.openStatus}
          disabled={!refresh.openStatus}
        >
          <AlertCircle size={14} aria-hidden="true" />
          <span>{refresh.message}</span>
        </button>
      )}
      <div className="shelf-title">
        {search === null ? (
          <>
            <h1>{t('书架', 'Library')}</h1>
            <button
              type="button"
              className="language"
              aria-label={t('切换语言', 'Switch language')}
              onClick={switchLanguage}
            >
              {courses[prefs.profile].label}
              <ChevronDown size={15} />
            </button>
            <button
              type="button"
              aria-label={t('搜索书架', 'Search library')}
              className="icon"
              onClick={() => setSearch('')}
            >
              <Search />
            </button>
            <button
              type="button"
              aria-label={t('书架布局', 'Library layout')}
              className="icon"
              onClick={() => setLayout(true)}
            >
              <LayoutGrid />
            </button>
            <button type="button" onClick={() => setImporting(true)} className="primary">
              <Plus size={18} />
              {t('导入', 'Import')}
            </button>
          </>
        ) : (
          <>
            <Search size={21} />
            <input
              className="search-books"
              aria-label={t('搜索书名或作者', 'Search title or author')}
              ref={(field) => {
                field?.focus()
              }}
              placeholder={t('搜索书名或作者', 'Search title or author')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setSearch(null)
              }}
            />
            <button
              type="button"
              data-dismiss-search
              aria-label={t('退出搜索', 'Close search')}
              className="icon"
              onClick={() => setSearch(null)}
            >
              <X />
            </button>
          </>
        )}
      </div>
      {visible.length === 0 && (
        <div className="empty">
          {books.length || search !== null ? (
            t('没有匹配的书籍', 'No matching books')
          ) : (
            <>
              <p>{t('导入第一本书，开始阅读', 'Import your first book to start reading')}</p>
              <button type="button" className="mt-2 min-h-11 text-primary" onClick={restoreClassic}>
                {t(`恢复《${classics[prefs.profile].title}》`, `Restore ${classics[prefs.profile].title}`)}
              </button>
            </>
          )}
        </div>
      )}
      <div className={list ? 'book-list' : 'book-grid'} data-columns={prefs.columns}>
        {visible.map((book) => (
          <article key={book.id} className="volume">
            <button type="button" className="volume-open" onClick={() => open(book)}>
              {book.cover ? (
                <img src={book.cover} alt="" className="cover" />
              ) : book.sample ? (
                <img src={`./covers/${book.sample}.svg`} alt="" className="cover" />
              ) : (
                <div className="cover blank-cover">
                  <small>{book.format.toUpperCase()}</small>
                  <strong>{book.title}</strong>
                </div>
              )}
              <div className="volume-label">
                <h2>{book.title}</h2>
                <div>
                  {book.cfi && <span>{Math.round(book.progress * 100)}% · </span>}
                  {book.author || book.format.toUpperCase()}
                  {book.sample && book.edition !== 'complete' && (
                    <span className="sample-badge">{t('精选试读', 'Excerpt')}</span>
                  )}
                </div>
              </div>
            </button>
            <button
              type="button"
              aria-label={t(`管理 ${book.title}`, `Manage ${book.title}`)}
              className="icon volume-more"
              onClick={() => setSelected(book)}
            >
              <Ellipsis />
            </button>
          </article>
        ))}
      </div>
      {selected && <BookActions book={selected} remove={remove} close={() => setSelected(null)} />}
      {layout && <ShelfLayout prefs={prefs} change={change} close={() => setLayout(false)} />}
      {importing && (
        <ImportDialog
          add={add}
          shelf={{ profile: prefs.profile, books, apply: editShelf }}
          close={() => setImporting(false)}
        />
      )}
      {refresh?.panel}
    </div>
  )
}
