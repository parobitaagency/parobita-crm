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
import MilestoneWatch from './components/MilestoneWatch'
import Asistan from './components/Asistan'
import Splash from './components/Splash'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ErrorBoundary>
    <BrowserRouter>
      <SessionProvider>
        <OfflineBar />
        <App />
        <MilestoneWatch />
        <Asistan />
      </SessionProvider>
      <Splash />
    </BrowserRouter>
    </ErrorBoundary>
  </StrictMode>,
)
