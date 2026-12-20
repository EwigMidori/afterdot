import { useMemo, useState } from 'react'
import { ratings, type Word } from '../word'
import { ListPages } from './ListPages'

const pageSize = 12

export function ReviewHistory({ word }: { word: Word }) {
  const [requested, setRequested] = useState(0)
  const [open, setOpen] = useState(false)
  const date = useMemo(
    () => new Intl.DateTimeFormat('zh-CN', { dateStyle: 'medium', timeStyle: 'short' }),
    [],
  )
  const reviews = word.history
  if (!reviews?.length) return null
  const count = Math.ceil(reviews.length / pageSize)
  const page = Math.min(requested, count - 1)
  const end = reviews.length - page * pageSize
  return (
    <details className="learn-records" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>复习记录 · {reviews.length}</summary>
      {open && (
        <>
          {word.status === 'learning' && word.memory && <p>下次复习　{date.format(word.memory.due)}</p>}
          <ol key={page}>
            {reviews
              .slice(Math.max(0, end - pageSize), end)
              .reverse()
              .map((item) => (
                <li key={JSON.stringify([item.reviewed, item.grade, item.due])}>
                  <time dateTime={item.reviewed.toISOString()}>{date.format(item.reviewed)}</time>
                  {ratings.find(([grade]) => grade === item.grade)?.[1]}
                </li>
              ))}
          </ol>
          <ListPages label="复习记录分页" page={page} count={count} move={setRequested} />
        </>
      )}
    </details>
  )
}
