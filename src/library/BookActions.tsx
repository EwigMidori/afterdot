import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { t } from '../language/pairs'
import type { Book } from './data'
import { BookDetails } from './details/BookDetails'

interface Props {
  book: Book
  remove: (item: Book) => void
  close: () => void
}

export function BookActions({ book, remove, close }: Props) {
  const [confirming, setConfirming] = useState(false)
  return (
    <Dialog
      title={confirming ? t('确认移除书籍？', 'Remove book?') : t('书籍详情', 'Book details')}
      close={close}
      back={confirming ? () => setConfirming(false) : close}
    >
      {confirming ? (
        <>
          <h3 className="book-name">{book.title}</h3>
          <p>
            {t(
              '进度和书签将一并移除，词库和复习记录保留。',
              'Progress and bookmarks will be removed. Your vocabulary and review history will stay.',
            )}
          </p>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setConfirming(false)}>
              {t('取消', 'Cancel')}
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                remove(book)
                close()
              }}
            >
              {t('确认移除', 'Remove')}
            </button>
          </div>
        </>
      ) : (
        <>
          <BookDetails book={book} />
          <div className="actions">
            <button type="button" className="danger" onClick={() => setConfirming(true)}>
              <Trash2 size={17} />
              {t('移除书籍', 'Remove book')}
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
