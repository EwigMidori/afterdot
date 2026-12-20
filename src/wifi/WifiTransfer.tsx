import { useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { courses } from '../language/courses'
import type { ShelfAccess } from '../library/shelfEdit'
import { useReceiver } from './hooks/useReceiver'
import { errorMessage } from './receiver'
import './transfer.css'

interface Props {
  shelf: ShelfAccess
  close: () => void
}
export function WifiTransfer({ shelf, close }: Props) {
  const [attempt, setAttempt] = useState(0)
  return (
    <TransferSession key={attempt} shelf={shelf} close={close} restart={() => setAttempt((a) => a + 1)} />
  )
}

function TransferSession({ shelf, close, restart }: Props & { restart: () => void }) {
  const { ticket, status, error, notice } = useReceiver(document, close, shelf)
  const formatTime = (seconds: number) =>
    `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`
  return (
    <Dialog title="Wi-Fi 传书" close={close}>
      {error ? (
        <>
          <p role="alert">{errorMessage(error)}</p>
          <div className="actions">
            <button type="button" className="primary" onClick={restart}>
              重新接收
            </button>
          </div>
        </>
      ) : ticket ? (
        <div className="wifi-session">
          <span className="wifi-caption">在同一 Wi-Fi 的浏览器中打开</span>
          <div className="wifi-address">{ticket.address}</div>
          <span className="wifi-caption">接收码</span>
          <div className="wifi-code">{ticket.code}</div>
          <p className="wifi-caption" role={status?.stage === 'waiting' ? 'timer' : 'status'}>
            {courses[shelf.profile].label}书架 ·{' '}
            {status?.stage === 'waiting' ? formatTime(status.seconds) : status ? '正在处理…' : '等待连接'}
          </p>
          {notice && (
            <p className="wifi-notice" role="status">
              {notice}
            </p>
          )}
          <p className="wifi-privacy">仅限可信网络 · 凭码管理书架</p>
        </div>
      ) : (
        <p role="status">正在开启接收…</p>
      )}
    </Dialog>
  )
}
