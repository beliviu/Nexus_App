import React from 'react'
import ReactDOM from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './app/App.jsx'
import './styles/index.css'
import './styles/features.css'
import './styles/galaxy.css'
import './styles/assistant-tools.css'
import './styles/review.css'
import './styles/scenery.css'
import './styles/focus.css'
import './styles/hourglass.css'
import './styles/intelligence.css'
import './styles/mobile.css'
import './styles/shell.css'
import './styles/study.css'
import './styles/study-tree.css'
import './styles/study-canvas.css'
import './styles/study-library.css'
import './styles/study-practice.css'
import './styles/ai-usage.css'
import './styles/worlds.css'
import './styles/screen.css'
import './styles/home.css'
import './styles/home-clocks.css'
import { registerServiceWorker } from './services/push/push.js'

registerServiceWorker()

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <App />
    </BrowserRouter>
  </React.StrictMode>,
)
