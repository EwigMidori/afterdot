import { isTauri } from '@tauri-apps/api/core'
import { FileUp, Wifi } from 'lucide-react'
import { useRef, useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { bookFileAccept, formatLabels } from '../engine/formats'
import { WifiTransfer } from '../wifi/WifiTransfer'
import type { ShelfAccess } from './shelfEdit'

interface ImportProps {
  shelf: ShelfAccess
  add: (file: File) => Promise<void>
  close: () => void
}
type ImportState = { status: 'idle' } | { status: 'saving' } | { status: 'failed'; message: string }
export function ImportDialog({ add, close, shelf }: ImportProps) {
  const [wireless, setWireless] = useState(false)
  const [state, setState] = useState<ImportState>({ status: 'idle' })
  const busy = state.status === 'saving'
  const native = isTauri()
  const input = useRef<HTMLInputElement>(null)
  const [body, setBody] = useState('')
  const [title, setTitle] = useState('')

  const addFile = async (file: File) => {
    if (busy) return
    setState({ status: 'saving' })
    try {
      await add(file)
      close()
    } catch (error) {
      setState({
        status: 'failed',
        message: error instanceof Error ? error.message : '导入失败，请检查设备空间',
      })
    }
  }
  if (wireless) return <WifiTransfer close={() => setWireless(false)} shelf={shelf} />
  return (
    <Dialog
      title="导入书籍"
      close={() => {
        if (!busy) close()
      }}
    >
      <input
        hidden
        ref={input}
        aria-label="选择文件"
        type="file"
        accept={native ? `${bookFileAccept},application/octet-stream` : bookFileAccept}
        onChange={(e) => {
          const file = e.target.files?.[0]
          if (file) void addFile(file)
          e.target.value = ''
        }}
      />
      <button type="button" className="file-action" disabled={busy} onClick={() => input.current?.click()}>
        <FileUp size={21} />
        <span>
          从设备选择 <small>{formatLabels.join(' / ')}</small>
        </span>
      </button>
      {native && (
        <button type="button" className="file-action mt-2" disabled={busy} onClick={() => setWireless(true)}>
          <Wifi size={21} />
          Wi-Fi 传书
        </button>
      )}
      {busy && (
        <p role="status" className="mt-3">
          正在读取书籍…
        </p>
      )}
      {state.status === 'failed' && (
        <p className="text-destructive mt-3" role="alert">
          {state.message}
        </p>
      )}
      <form
        className="paste"
        onSubmit={(e) => {
          e.preventDefault()
          if (body.trim())
            void addFile(
              new File([body], `${title.trim() || body.trim().split('\n')[0].slice(0, 25)}.txt`, {
                type: 'text/plain',
              }),
            )
        }}
      >
        <label htmlFor="text-content">粘贴文本</label>
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          aria-label="标题"
          placeholder="标题（可选）"
        />
        <textarea
          id="text-content"
          placeholder="在此粘贴正文"
          value={body}
          onChange={(e) => setBody(e.target.value)}
        />
        <button type="submit" className="primary" disabled={!body.trim() || busy}>
          导入并阅读
        </button>
      </form>
    </Dialog>
  )
}
