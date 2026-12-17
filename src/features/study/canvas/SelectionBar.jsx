import { useEffect, useRef, useState } from 'react'
import { Panel } from '@xyflow/react'
import { Copy, Palette, Trash2 } from 'lucide-react'
import { noteColors } from '../../../lib/productivityValidation.js'

const colourName = (key) => key.charAt(0).toUpperCase() + key.slice(1)

// Actions for the selected blocks. Colour only shows when one of them is a
// sticky note or a callout.
export default function SelectionBar({ count, canColour, colour, onDelete, onDuplicate, onColour }) {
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
    <Panel className="canvas-selection nodrag nopan nowheel" position="bottom-center">
      <div aria-label="Selected blocks" className="canvas-toolbar-row" ref={root} role="toolbar">
        <span className="canvas-count">{count} selected</span>
        <button aria-label="Duplicate" className="canvas-tool" onClick={onDuplicate} title="Duplicate" type="button">
          <Copy aria-hidden="true" size={16} /> <span className="canvas-tool-text">Duplicate</span>
        </button>
        {canColour && (
          <div className="canvas-menu-wrap">
            <button aria-expanded={open} aria-haspopup="menu" aria-label="Colour" className="canvas-tool" onClick={() => setOpen((value) => !value)} title="Colour" type="button">
              <Palette aria-hidden="true" size={16} /> <span className="canvas-tool-text">Colour</span>
            </button>
            {open && (
              <div aria-label="Colour" className="canvas-menu" role="radiogroup">
                {noteColors.map((key) => (
                  <button
                    aria-checked={colour === key}
                    className="canvas-menu-item"
                    key={key}
                    onClick={() => { onColour(key); setOpen(false) }}
                    role="radio"
                    type="button"
                  >
                    <span aria-hidden="true" className={`canvas-swatch is-colour-${key}`} />
                    {colourName(key)}
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
        <button aria-label="Delete" className="canvas-tool is-danger" onClick={onDelete} title="Delete" type="button">
          <Trash2 aria-hidden="true" size={16} /> <span className="canvas-tool-text">Delete</span>
        </button>
      </div>
    </Panel>
  )
}
