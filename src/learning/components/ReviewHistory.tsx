import { useMemo, useState } from 'react'
import { explanationLanguage, t } from '../../language/pairs'
import { ratings, type Word } from '../word'
import { ListPages } from './ListPages'

const pageSize = 12

export function ReviewHistory({ word }: { word: Word }) {
  const [requested, setRequested] = useState(0)
  const [open, setOpen] = useState(false)
  const date = useMemo(
    () => new Intl.DateTimeFormat(explanationLanguage(), { dateStyle: 'medium', timeStyle: 'short' }),
    [],
  )
  const reviews = word.history
  if (!reviews?.length) return null
  const count = Math.ceil(reviews.length / pageSize)
  const page = Math.min(requested, count - 1)
  const end = reviews.length - page * pageSize
  return (
    <details className="learn-records" onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        {t('复习记录', 'Review history')} · {reviews.length}
      </summary>
      {open && (
        <>
          {word.status === 'learning' && word.memory && (
            <p>
              {t('下次复习', 'Next review')}　{date.format(word.memory.due)}
            </p>
          )}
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
          <ListPages
            label={t('复习记录分页', 'Review history pages')}
            page={page}
            count={count}
            move={setRequested}
          />
        </>
      )}
    </details>
  )
}
