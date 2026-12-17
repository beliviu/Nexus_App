import { useCallback, useEffect, useMemo } from 'react'
import { ReactFlow, ReactFlowProvider } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import BlockNode from './BlockNode.jsx'
import CanvasToolbar from './CanvasToolbar.jsx'
import PaperLayer from './PaperLayer.jsx'
import { canvasLimits } from './canvasModel.js'
import { estimateHeight, setPaper } from './canvasOps.js'
import useCanvasBody from './useCanvasBody.js'

const nodeTypes = { block: BlockNode }
const proOptions = { hideAttribution: true }
const paperKey = 'nexus.canvasPaper'

function toNode(block) {
  return {
    id: block.id,
    type: 'block',
    position: { x: block.x, y: block.y },
    data: { block },
    initialWidth: block.w,
    initialHeight: estimateHeight(block),
    draggable: false,
    selectable: false,
    connectable: false,
  }
}

function Sheet({ initialBody, onChange, onReady }) {
  const sheet = useCanvasBody(initialBody, onChange)
  const { body, apply, setViewportSilently } = sheet
  const nodes = useMemo(() => body.blocks.map(toNode), [body.blocks])

  useEffect(() => {
    onReady?.({ getBody: sheet.getBody })
    return () => onReady?.(null)
  }, [onReady, sheet.getBody])

  const choosePaper = useCallback((paper) => {
    apply((current) => setPaper(current, paper))
    try { localStorage.setItem(paperKey, paper) } catch { /* private mode */ }
  }, [apply])

  return (
    <div className="canvas-sheet" data-paper={body.paper}>
      <ReactFlow
        defaultViewport={body.viewport}
        edges={[]}
        maxZoom={canvasLimits.maxZoom}
        minZoom={canvasLimits.minZoom}
        nodeTypes={nodeTypes}
        nodes={nodes}
        nodesConnectable={false}
        nodesDraggable={false}
        onlyRenderVisibleElements
        onMoveEnd={(_event, viewport) => setViewportSilently(viewport)}
        panOnScroll
        proOptions={proOptions}
        zoomOnDoubleClick={false}
        zoomOnPinch
      >
        <PaperLayer paper={body.paper} />
        <CanvasToolbar
          canRedo={sheet.canRedo}
          canUndo={sheet.canUndo}
          onPaper={choosePaper}
          onRedo={sheet.redo}
          onUndo={sheet.undo}
          paper={body.paper}
        />
      </ReactFlow>
    </div>
  )
}

// The Free page: a sheet of blocks you can place anywhere.
export default function CanvasEditor(props) {
  return (
    <ReactFlowProvider>
      <Sheet {...props} />
    </ReactFlowProvider>
  )
}
