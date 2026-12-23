import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import '@fontsource-variable/overpass'
import '@fontsource/rozha-one'
import '@fontsource-variable/anek-devanagari/wdth.css'
import 'remixicon/fonts/remixicon.css'
import './index.css'
import './utils/theme'
import './utils/install'
import App from './App.jsx'

navigator.serviceWorker?.register('/sw.js').catch(() => {}) // the site works without it

createRoot(document.getElementById('root')).render(
  <StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </StrictMode>
)
