import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import ThemeSwitch from './components/ThemeSwitch'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
    <ThemeSwitch />
  </StrictMode>,
)
