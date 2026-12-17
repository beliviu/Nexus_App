import { useEffect, useRef, useState } from 'react'
import { Panel, useReactFlow } from '@xyflow/react'
import { Maximize, Redo2, Undo2 } from 'lucide-react'
import { paperStyles } from './canvasModel.js'

const paperLabels = { theme: 'Theme', transparent: 'Transparent', hvs: 'HVS', lined: 'Lined' }

export function fitSheet(flow) {
  flow.fitView({ padding: 0.15, minZoom: 0.25, maxZoom: 1, duration: 200 })
}

export default function CanvasToolbar({ paper, onPaper, canUndo, canRedo, onUndo, onRedo }) {
  const flow = useReactFlow()
  const [open, setOpen] = useState(false)
  const root = useRef(null)

  useEffect(() => {
    if (!open) return undefined
    const close = (event) => { if (!root.current?.contains(event.target)) setOpen(false) }
    const key = (event) => { if (event.key === 'Escape') setOpen(false) }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', key)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', key)
    }
  }, [open])

  return (
    <Panel className="canvas-toolbar" position="top-left">
      <div className="canvas-toolbar-row" ref={root}>
        <div className="canvas-menu-wrap">
          <button aria-expanded={open} aria-haspopup="menu" className="canvas-tool" onClick={() => setOpen((value) => !value)} type="button">
            Paper
          </button>
          {open && (
            <div aria-label="Paper style" className="canvas-menu" role="radiogroup">
              {paperStyles.map((key) => (
                <button
                  aria-checked={paper === key}
                  className="canvas-menu-item"
                  key={key}
                  onClick={() => { onPaper(key); setOpen(false) }}
                  role="radio"
                  type="button"
                >
                  <span aria-hidden="true" className={`canvas-swatch is-${key}`} />
                  {paperLabels[key]}
                </button>
              ))}
            </div>
          )}
        </div>
        <button aria-label="Fit all blocks" className="canvas-tool is-icon" onClick={() => fitSheet(flow)} title="Fit all blocks" type="button">
          <Maximize aria-hidden="true" size={16} />
        </button>
        <button aria-label="Undo" className="canvas-tool is-icon" disabled={!canUndo} onClick={onUndo} title="Undo" type="button">
          <Undo2 aria-hidden="true" size={16} />
        </button>
        <button aria-label="Redo" className="canvas-tool is-icon" disabled={!canRedo} onClick={onRedo} title="Redo" type="button">
          <Redo2 aria-hidden="true" size={16} />
        </button>
      </div>
    </Panel>
  )
}
