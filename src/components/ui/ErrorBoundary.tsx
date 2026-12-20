import { Component, type ReactNode } from 'react'
import { t } from '../../language/pairs'

interface Props {
  children: ReactNode
  recover: () => void
}
export class ErrorBoundary extends Component<Props, { failed: boolean }> {
  state = { failed: false }
  static getDerivedStateFromError() {
    return { failed: true }
  }
  render() {
    if (!this.state.failed) return this.props.children
    return (
      <section role="alert" className="error-fallback">
        <h2>{t('页面加载遇到问题', 'Something went wrong')}</h2>
        <p>{t('可以返回书架重新打开。', 'Return to your library and try again.')}</p>
        <button type="button" className="primary" onClick={this.props.recover}>
          {t('返回书架', 'Back to library')}
        </button>
      </section>
    )
  }
}
