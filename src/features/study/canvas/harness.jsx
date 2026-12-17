// Dev-only page for the browser checks in scripts/canvas-smoke.mjs. It mounts
// the Free page alone, with a body held in memory and exposed on window.__canvas.
import { StrictMode, useEffect } from 'react'
import ReactDOM from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import '../../../styles/index.css'
import '../../../styles/features.css'
import '../../../styles/study.css'
import '../../../styles/study-canvas.css'
import CanvasEditor from './CanvasEditor.jsx'
import { canvasLimits, emptyCanvas } from './canvasModel.js'

const text = (value) => ({ type: 'doc', content: [{ type: 'paragraph', content: [{ type: 'text', text: value }] }] })
const block = (id, x, y, value, extra = {}) => ({ id, kind: 'text', x, y, w: 280, doc: text(value), ...extra })

function seeded(name) {
  const body = emptyCanvas('theme')
  if (name === 'basic') body.blocks = [block('a', 40, 80, 'Hello sheet'), block('b', 400, 120, 'Second block')]
  if (name === 'linked') {
    body.blocks = [block('a', 40, 80, 'Hello sheet'), block('b', 400, 120, 'Second block'), { id: 's', kind: 'sticky', x: 40, y: 300, w: 200, color: 'yellow', doc: text('A sticky') }]
    body.links = [{ id: 'l1', from: 'a', to: 'b' }]
  }
  if (name === 'far') body.blocks = [block('a', -100000, -100000, 'Far away'), block('b', 100000, 100000, 'Also far')]
  if (name === 'full') {
    body.blocks = Array.from({ length: canvasLimits.blocks }, (_, index) => block(`b${index}`, (index % 20) * 320, Math.floor(index / 20) * 160, `Block ${index}`))
  }
  return body
}

const params = new URLSearchParams(window.location.search)
let latest = seeded(params.get('seed') ?? '')
let changes = 0
let lateChanges = 0
let hostGone = false
let api = null
let root = null

// Stands in for the Study page: its autosave hook cleans up before the sheet does.
function Host({ children }) {
  useEffect(() => {
    hostGone = false
    return () => { hostGone = true }
  }, [])
  return children
}

window.__canvas = {
  getBody: () => api?.getBody() ?? latest,
  getViewport: () => (api?.getBody() ?? latest).viewport,
  changes: () => changes,
  lateChanges: () => lateChanges,
  leave: () => root.render(null),
  setView: (view) => api?.setView(view),
  applySummary: (...args) => api?.applySummary?.(...args),
}

function onChange(next) {
  latest = next
  changes += 1
  if (hostGone) lateChanges += 1
}

root = ReactDOM.createRoot(document.getElementById('root'))
root.render(
  <StrictMode>
    <MemoryRouter>
      <Host>
        <div style={{ height: '100%' }}>
          <CanvasEditor initialBody={latest} onChange={onChange} onReady={(value) => { api = value }} />
        </div>
      </Host>
    </MemoryRouter>
  </StrictMode>,
)
