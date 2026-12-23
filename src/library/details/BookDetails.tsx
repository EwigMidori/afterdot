import { explanationLanguage, t } from '../../language/pairs'
import type { Book } from '../data'
import { formatSize } from './length'
import { useBookStats } from './useBookStats'
import './book-details.css'

export function BookDetails({ book }: { book: Book }) {
  const { data, bytes, pending, retry } = useBookStats(book)
  const cover = book.cover ?? (book.sample ? `./covers/${book.sample}.svg` : null)
  const source =
    book.edition === 'complete'
      ? t('完整公版原著', 'Complete edition')
      : book.sample
        ? t('精选试读', 'Excerpt')
        : ''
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
          <dt>{book.profile === 'en' ? t('估算词数', 'Est. words') : t('估算字数', 'Est. chars')}</dt>
          <dd>{data?.length.toLocaleString(explanationLanguage() === 'en' ? 'en-US' : 'zh-CN') ?? empty}</dd>
        </div>
        <div>
          <dt>{t('章节', 'Chapters')}</dt>
          <dd>{data?.chapters ?? book.chapters ?? empty}</dd>
        </div>
        <div>
          <dt>{t('书签', 'Bookmarks')}</dt>
          <dd>{book.bookmarks.length}</dd>
        </div>
        <div>
          <dt>{t('已读', 'Read')}</dt>
          <dd>{Math.round(book.progress * 100)}%</dd>
        </div>
      </dl>
      {retry && (
        <button type="button" className="secondary" onClick={retry}>
          {t('重新统计', 'Recount')}
        </button>
      )}
    </>
  )
}
