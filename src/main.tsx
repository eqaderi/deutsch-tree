import '@fontsource-variable/outfit/wght.css'
import '@fontsource-variable/vazirmatn/wght.css'
import './app/styles.css'

import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { App } from './app/App.tsx'
import { keepSiteForOffline } from './app/newVersion.ts'

const root = document.getElementById('root')
if (!root) throw new Error('index.html has no #root element')

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

keepSiteForOffline()
