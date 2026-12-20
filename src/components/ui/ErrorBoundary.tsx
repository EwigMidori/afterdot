import { Component, type ReactNode } from 'react'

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
        <h2>页面加载遇到问题</h2>
        <p>可以返回书架重新打开。</p>
        <button type="button" className="primary" onClick={this.props.recover}>
          返回书架
        </button>
      </section>
    )
  }
}
