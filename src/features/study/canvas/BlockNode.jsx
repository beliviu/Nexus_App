import { memo, useRef, useState } from 'react'
import { Handle, Position, useReactFlow } from '@xyflow/react'
import { GripHorizontal, Plus } from 'lucide-react'
import BlockEditor from './BlockEditor.jsx'
import { canvasLimits } from './canvasModel.js'
import { useCanvas } from './canvasContext.js'

const sides = [
  ['top', Position.Top, 'Add block above'],
  ['right', Position.Right, 'Add block to the right'],
  ['bottom', Position.Bottom, 'Add block below'],
  ['left', Position.Left, 'Add block to the left'],
]

const clampWidth = (value) => Math.round(Math.min(canvasLimits.maxWidth, Math.max(canvasLimits.minWidth, value)))

// A block on the sheet. Its width is stored; its height follows the text.
// The strip on top moves it, the corner resizes it, a second tap edits it.
function BlockNode({ data, selected }) {
  const { block, editing } = data
  const canvas = useCanvas()
  const flow = useReactFlow()
  const [liveWidth, setLiveWidth] = useState(null)
  const drag = useRef(null)
  const showPlus = Boolean(selected && !editing)

  function startResize(event) {
    event.stopPropagation()
    event.currentTarget.setPointerCapture(event.pointerId)
    drag.current = { x: event.clientX, width: block.w, zoom: flow.getZoom() || 1 }
  }
  function moveResize(event) {
    if (!drag.current) return
    setLiveWidth(clampWidth(drag.current.width + (event.clientX - drag.current.x) / drag.current.zoom))
  }
  function endResize(event) {
    if (!drag.current) return
    const width = clampWidth(drag.current.width + (event.clientX - drag.current.x) / drag.current.zoom)
    drag.current = null
    setLiveWidth(null)
    if (width !== block.w) canvas.resize(block.id, width)
  }

  return (
    <div
      className={`canvas-block${selected ? ' is-selected' : ''}${editing ? ' is-editing' : ''}`}
      data-color={block.color}
      data-kind={block.kind}
      data-role={block.role}
      style={{ width: liveWidth ?? block.w }}
    >
      {!editing && (
        <div aria-hidden="true" className="canvas-handle" title="Drag to move">
          <GripHorizontal size={16} />
        </div>
      )}
      <BlockEditor
        block={block}
        editable={editing}
        onDoc={canvas.setDoc}
        onEditMath={canvas.editMath}
        onEditor={canvas.registerEditor}
        onEscape={canvas.stopEditing}
        onLink={canvas.openLink}
        onRegisterFlush={canvas.registerFlush}
      />
      {sides.map(([side, position, label]) => (
        <Handle className={`canvas-dot${showPlus ? ' is-live' : ''}`} id={side} isConnectable={showPlus} key={side} position={position} type="source">
          {showPlus && (
            <button aria-label={label} className="canvas-plus nodrag nopan" onClick={() => canvas.addChild(block.id, side)} title={label} type="button">
              <Plus aria-hidden="true" size={16} />
            </button>
          )}
        </Handle>
      ))}
      {selected && !editing && (
        <div
          aria-label="Resize block"
          className="canvas-resize nodrag nopan"
          onPointerCancel={endResize}
          onPointerDown={startResize}
          onPointerMove={moveResize}
          onPointerUp={endResize}
          role="separator"
        />
      )}
    </div>
  )
}

export default memo(BlockNode)
