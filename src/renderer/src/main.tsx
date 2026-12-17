import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import '@fontsource-variable/nunito/index.css'
import '@fontsource-variable/nunito/wght-italic.css'
import '@fontsource-variable/fraunces/index.css'
import '@fontsource-variable/fraunces/wght-italic.css'
import './styles/tokens.css'
import './styles/base.css'
import './styles/library.css'
import './styles/editor.css'
import './styles/note-window.css'
import { App } from './App'

const container = document.getElementById('root')
if (!container) {
  throw new Error('Hearth could not find its root element.')
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>
)
