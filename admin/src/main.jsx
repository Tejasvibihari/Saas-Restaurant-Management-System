import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ConfirmProvider from './components/ui/ConfirmProvider.jsx'
import AuthProvider from './features/auth/AuthProvider.jsx'
import ThemeProvider from './theme/ThemeProvider.jsx'

// Pages load as separate files. After a deploy, a tab opened before it asks for
// files that no longer exist: reload once to pick up the new version.
window.addEventListener('vite:preloadError', (event) => {
  const key = 'rms:reloaded-for-update'
  if (sessionStorage.getItem(key)) return
  sessionStorage.setItem(key, '1')
  event.preventDefault()
  window.location.reload()
})
// Forget the reload once the new version has run for a while, so a later deploy
// can reload again (but a file that is truly missing cannot cause a reload loop).
window.addEventListener('load', () => {
  setTimeout(() => sessionStorage.removeItem('rms:reloaded-for-update'), 30000)
})

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <ThemeProvider>
      <ConfirmProvider>
        <AuthProvider>
          <App />
        </AuthProvider>
      </ConfirmProvider>
    </ThemeProvider>
  </StrictMode>,
)
