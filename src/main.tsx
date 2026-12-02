import './lib/autoupdate'
import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import './styles.css'
import './glass.css'
import App from './App'
import { SessionProvider } from './lib/session'
import ErrorBoundary from './components/ErrorBoundary'
import OfflineBar from './components/OfflineBar'
import IdleNudge from './components/IdleNudge'
import MilestoneWatch from './components/MilestoneWatch'
import Asistan from './components/Asistan'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
    <BrowserRouter>
      <SessionProvider>
        <OfflineBar />
        <App />
        <IdleNudge />
        <MilestoneWatch />
        <Asistan />
      </SessionProvider>
    </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
