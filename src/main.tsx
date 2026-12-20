import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import './base.css'
import './components/ui/controls.css'
import { createRoot } from 'react-dom/client'
import { App } from './App'
import { ErrorBoundary } from './components/ui/ErrorBoundary'

import { t } from './language/pairs'

const client = new QueryClient({
  defaultOptions: {
    queries: { refetchOnWindowFocus: false, retry: false, networkMode: 'always' },
    mutations: { retry: false, networkMode: 'always' },
  },
})
const root = document.getElementById('root')
if (!root) throw new Error(t('找不到应用容器', 'The app container is missing.'))
createRoot(root).render(
  <ErrorBoundary
    recover={() => {
      localStorage.removeItem('last')
      window.location.reload()
    }}
  >
    <QueryClientProvider client={client}>
      <App />
    </QueryClientProvider>
  </ErrorBoundary>,
)
