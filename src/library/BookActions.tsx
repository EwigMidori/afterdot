import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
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
      title={confirming ? '确认移除书籍？' : '书籍详情'}
      close={close}
      back={confirming ? () => setConfirming(false) : close}
    >
      {confirming ? (
        <>
          <h3 className="book-name">{book.title}</h3>
          <p>进度和书签将一并移除，词库和复习记录保留。</p>
          <div className="actions">
            <button type="button" className="secondary" onClick={() => setConfirming(false)}>
              取消
            </button>
            <button
              type="button"
              className="danger"
              onClick={() => {
                remove(book)
                close()
              }}
            >
              确认移除
            </button>
          </div>
        </>
      ) : (
        <>
          <BookDetails book={book} />
          <div className="actions">
            <button type="button" className="danger" onClick={() => setConfirming(true)}>
              <Trash2 size={17} />
              移除书籍
            </button>
          </div>
        </>
      )}
    </Dialog>
  )
}
