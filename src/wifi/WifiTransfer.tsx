import { useState } from 'react'
import { Dialog } from '../components/ui/Dialog'
import { courses } from '../language/courses'
import { t } from '../language/pairs'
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
    <Dialog title={t('Wi-Fi 传书', 'Wi-Fi transfer')} close={close}>
      {error ? (
        <>
          <p role="alert">{errorMessage(error)}</p>
          <div className="actions">
            <button type="button" className="primary" onClick={restart}>
              {t('重新接收', 'Try again')}
            </button>
          </div>
        </>
      ) : ticket ? (
        <div className="wifi-session">
          <span className="wifi-caption">
            {t('在同一 Wi-Fi 的浏览器中打开', 'Open in a browser on the same Wi-Fi')}
          </span>
          <div className="wifi-address">{ticket.address}</div>
          <span className="wifi-caption">{t('接收码', 'Code')}</span>
          <div className="wifi-code">{ticket.code}</div>
          <p className="wifi-caption" role={status?.stage === 'waiting' ? 'timer' : 'status'}>
            {t(`${courses[shelf.profile].label}书架`, `${courses[shelf.profile].label} library`)} ·{' '}
            {status?.stage === 'waiting'
              ? formatTime(status.seconds)
              : status
                ? t('正在处理…', 'Working…')
                : t('等待连接', 'Waiting')}
          </p>
          {notice && (
            <p className="wifi-notice" role="status">
              {notice}
            </p>
          )}
          <p className="wifi-privacy">
            {t('仅限可信网络 · 凭码管理书架', 'Trusted networks only · Code required')}
          </p>
        </div>
      ) : (
        <p role="status">{t('正在开启接收…', 'Starting receiver…')}</p>
      )}
    </Dialog>
  )
}
