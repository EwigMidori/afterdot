import { ChevronDown, Ellipsis, LayoutGrid, Plus, Search, X } from 'lucide-react'
import { useState } from 'react'
import type { SettingsProps } from '../appearance/Appearance'
import { courses } from '../language/courses'
import { t } from '../language/pairs'
import { classics } from '../samples/classics'
import { BookActions } from './BookActions'
import type { Book } from './data'
import { ImportDialog } from './ImportDialog'
import { ShelfLayout } from './ShelfLayout'
import type { ShelfAccess } from './shelfEdit'
import './shelf.css'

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
  const match = (search ?? '').trim().toLocaleLowerCase()
  const visible = books.filter((book) => `${book.title} ${book.author}`.toLowerCase().includes(match))
  const list = prefs.mode === 'list'
  return (
    <>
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
    </>
  )
}
