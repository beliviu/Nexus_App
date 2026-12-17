import { useEffect, useState } from 'react'
import { BaseEdge, EdgeLabelRenderer, getBezierPath } from '@xyflow/react'
import { Trash2 } from 'lucide-react'
import { canvasLimits } from './canvasModel.js'
import { useCanvas } from './canvasContext.js'

// A line between two blocks: a curve with an arrow at the end. Tapping it
// selects it, which opens a small field for the label and a delete button.
export default function LinkEdge({ id, sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition, data, selected, markerEnd }) {
  const canvas = useCanvas()
  const [path, labelX, labelY] = getBezierPath({ sourceX, sourceY, targetX, targetY, sourcePosition, targetPosition })
  const label = data?.label ?? ''
  const [text, setText] = useState(label)
  useEffect(() => setText(label), [label])

  const commit = () => { if (text.trim() !== label) canvas.setLabel(id, text) }

  return (
    <>
      <BaseEdge className={`canvas-line${selected ? ' is-selected' : ''}`} id={id} interactionWidth={32} markerEnd={markerEnd} path={path} />
      {(selected || label) && (
        <EdgeLabelRenderer>
          <div
            className="canvas-line-label nodrag nopan"
            style={{ transform: `translate(-50%, -50%) translate(${labelX}px, ${labelY}px)` }}
          >
            {selected ? (
              <div className="canvas-line-editor">
                <input
                  aria-label="Line label"
                  autoFocus
                  maxLength={canvasLimits.labelLength}
                  onBlur={commit}
                  onChange={(event) => setText(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === 'Enter') { event.preventDefault(); commit() }
                    if (event.key === 'Escape') { setText(label); event.currentTarget.blur() }
                    event.stopPropagation()
                  }}
                  placeholder="Label"
                  value={text}
                />
                <button aria-label="Delete line" onClick={() => canvas.removeLine(id)} title="Delete line" type="button">
                  <Trash2 aria-hidden="true" size={15} />
                </button>
              </div>
            ) : (
              <button className="canvas-line-text" onClick={() => canvas.selectEdge(id)} type="button">{label}</button>
            )}
          </div>
        </EdgeLabelRenderer>
      )}
    </>
  )
}
