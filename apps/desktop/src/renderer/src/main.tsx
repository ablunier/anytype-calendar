import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import { RenderErrorBoundary } from './components/app/RenderErrorBoundary'
import { reloadWindow } from './lib/reload-window'
import './i18n'
import './styles/index.css'

ReactDOM.createRoot(document.getElementById('root') as HTMLElement).render(
  <React.StrictMode>
    <RenderErrorBoundary onReload={reloadWindow}>
      <App />
    </RenderErrorBoundary>
  </React.StrictMode>,
)
