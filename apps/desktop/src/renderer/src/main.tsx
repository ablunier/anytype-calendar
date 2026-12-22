import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { RenderErrorBoundary } from './components/app/RenderErrorBoundary'
import './i18n'
import './styles/index.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <RenderErrorBoundary onReload={() => window.location.reload()}>
      <App />
    </RenderErrorBoundary>
  </React.StrictMode>,
)
