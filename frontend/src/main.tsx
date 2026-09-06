import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App'
import CursorGlow from './components/CursorGlow'
import { ThemeProvider } from './theme'
import './index.css'

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <ThemeProvider>
      <CursorGlow />
      <App />
    </ThemeProvider>
  </React.StrictMode>,
)
