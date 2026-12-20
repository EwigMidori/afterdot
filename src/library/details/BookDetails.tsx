import type { Book } from '../data'
import { formatSize } from './length'
import { useBookStats } from './useBookStats'
import './book-details.css'

export function BookDetails({ book }: { book: Book }) {
  const { data, bytes, pending, retry } = useBookStats(book)
  const cover = book.cover ?? (book.sample ? `./covers/${book.sample}.svg` : null)
  const source = book.edition === 'complete' ? '内置全本' : book.sample ? '内置试读' : ''
  const empty = pending ? '…' : '—'
  return (
    <>
      <div className="book-summary">
        {cover && <img className="cover" src={cover} alt="" />}
        <div>
          <h3 className="book-name">{book.title}</h3>
          {book.author && <p>{book.author}</p>}
          <p>{[source, book.format.toUpperCase(), bytes && formatSize(bytes)].filter(Boolean).join(' · ')}</p>
        </div>
      </div>
      <dl className="book-stats" aria-busy={pending}>
        <div>
          <dt>{book.profile === 'en' ? '估算词数' : '估算字数'}</dt>
          <dd>{data?.length.toLocaleString('zh-CN') ?? empty}</dd>
        </div>
        <div>
          <dt>章节</dt>
          <dd>{data?.chapters ?? book.chapters ?? empty}</dd>
        </div>
        <div>
          <dt>书签</dt>
          <dd>{book.bookmarks.length}</dd>
        </div>
        <div>
          <dt>已读</dt>
          <dd>{Math.round(book.progress * 100)}%</dd>
        </div>
      </dl>
      {retry && (
        <button type="button" className="secondary" onClick={retry}>
          重新统计
        </button>
      )}
    </>
  )
}
