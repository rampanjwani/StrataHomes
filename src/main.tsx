import '@fontsource-variable/manrope'
import '@fontsource-variable/newsreader'
import React from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './editorial.css'
import './sequence.css'

createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>,
)
