import { isTauri } from '@tauri-apps/api/core'
import { useEffect, useRef, useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { courses } from '../language/courses'
import { t } from '../language/pairs'
import type { ShelfAccess } from '../library/shelfEdit'
import { consume, listShared, type SharedBook } from './inbox'

export function SharedBooks({ shelf }: { shelf: ShelfAccess }) {
  const [items, setItems] = useState<SharedBook[]>([])
  const [results, setResults] = useState<string[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(false)
  const defer = useRef(false)
  const work = useRef<AbortController | null>(null)
  const waiting = items.length > 0
  useEffect(() => {
    if (!isTauri() || waiting || error) return
    let current = true
    let request = 0
    const fail = () => setError(true)
    const scan = () => {
      const seq = ++request
      void listShared()
        .then((files) => {
          if (current && seq === request) setItems(files)
        })
        .catch(() => {
          if (current && seq === request) fail()
        })
    }
    const visible = () => {
      if (!document.hidden) scan()
    }
    window.addEventListener('focus', scan)
    document.addEventListener('visibilitychange', visible)
    window.addEventListener('shared-books', scan)
    window.addEventListener('shared-books-error', fail)
    if (!defer.current) scan()
    defer.current = false
    return () => {
      current = false
      window.removeEventListener('focus', scan)
      document.removeEventListener('visibilitychange', visible)
      window.removeEventListener('shared-books', scan)
      window.removeEventListener('shared-books-error', fail)
    }
  }, [waiting, error])
  useEffect(() => () => work.current?.abort(), [])

  async function process(discard: boolean) {
    if (work.current) return
    work.current = new AbortController()
    const { signal } = work.current
    setBusy(true)
    try {
      for (const item of items) {
        const message = await consume(item, shelf, discard, signal)
        if (signal.aborted) return
        setResults((old) => [...old, message])
      }
      if (discard) finish()
    } catch {
      if (!signal.aborted) setError(true)
    } finally {
      work.current = null
      setBusy(false)
    }
  }
  function finish() {
    setItems([])
    setResults([])
    setError(false)
  }
  if (!waiting && !error) return null
  const done = results.length > 0 && !busy
  const title = t('接收分享的书籍', 'Shared books')
  const label = courses[shelf.profile].label
  return (
    <Dialog
      title={title}
      close={() => {
        if (busy) return
        defer.current = !done
        finish()
      }}
    >
      {error ? (
        <p role="alert">
          {t('读取分享文件失败，请检查存储空间。', 'Could not access shared files. Check device storage.')}
        </p>
      ) : (
        <>
          <p>{t(`导入到${label}书架`, `Import to the ${label} shelf`)}</p>
          <ul className="my-4 grid gap-2 pl-5 wrap-anywhere" aria-live="polite">
            {items.map((item, index) => (
              <li key={item.id}>
                {item.size ? (
                  <bdi>{item.name}</bdi>
                ) : (
                  t(
                    '部分文件无法接收。每次最多 10 本，支持 EPUB、TXT、MOBI、AZW3，每本最多 32 MiB。',
                    'Some files could not be received. Share up to 10 EPUB, TXT, MOBI or AZW3 files of up to 32 MiB each.',
                  )
                )}
                {results[index] && <> · {results[index]}</>}
              </li>
            ))}
          </ul>
          {!done && !busy && items.some((item) => item.size > 0) && (
            <p className="text-sm">
              {t(
                '要换书架，请关闭此窗口后切换语言。暂存文件保留 24 小时。',
                'To use another shelf, close this window and switch languages. Shared files expire after 24 hours.',
              )}
            </p>
          )}
        </>
      )}
      <div className="actions">
        {error ? (
          <button type="button" onClick={finish}>
            {t('重试', 'Retry')}
          </button>
        ) : done ? (
          <button type="button" className="primary" onClick={finish}>
            {t('完成', 'Done')}
          </button>
        ) : (
          <>
            <button type="button" disabled={busy} onClick={() => void process(true)}>
              {t('忽略', 'Dismiss')}
            </button>
            {items.some((i) => i.size > 0) && (
              <button type="button" className="primary" disabled={busy} onClick={() => void process(false)}>
                {busy ? t('正在导入…', 'Importing…') : t('导入', 'Import')}
              </button>
            )}
          </>
        )}
      </div>
    </Dialog>
  )
}
