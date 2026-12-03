import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import ConfirmProvider from './components/ui/ConfirmProvider.jsx'
import AuthProvider from './features/auth/AuthProvider.jsx'
import ThemeProvider from './theme/ThemeProvider.jsx'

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
