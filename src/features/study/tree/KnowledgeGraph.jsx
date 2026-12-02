import { memo, useRef } from 'react'
import { Background, MiniMap, Panel, ReactFlow, useReactFlow } from '@xyflow/react'
import { Maximize, ZoomIn, ZoomOut } from 'lucide-react'
import ConceptNode from './ConceptNode.jsx'
import { edgeTypes, TreeMarkers } from './RelationEdge.jsx'
import { fitOptions, motion } from './treeModel.js'
import useFlowNodes from './useFlowNodes.js'

const nodeTypes = { concept: ConceptNode }
const holdMs = 550
const proOptions = { hideAttribution: true }
// The first view keeps cards readable; the fit button shows everything.
const initialFit = { ...fitOptions, minZoom: 0.6 }
const minimapSize = { width: 168, height: 112 }

const minimapClass = (item) => `tree-mini is-${item.data.node.understanding_status}`

// The node under a finger or pointer, for links dropped on a card rather
// than exactly on its small handle.
function nodeIdAt(event) {
  const point = event.changedTouches?.[0] ?? event
  if (point?.clientX == null) return null
  const element = document.elementFromPoint(point.clientX, point.clientY)
  return element?.closest('.react-flow__node')?.dataset.id ?? null
}

function KnowledgeGraph({
  view,
  edges,
  selectRequest,
  isPhone,
  searching,
  onMoveNodes,
  onEdgesChange,
  onSelectionChange,
  onNodeClick,
  onPaneClick,
  onLinkRequest,
  onCreateAt,
}) {
  const flow = useReactFlow()
  const hold = useRef(null)
  const [nodes, onNodesChange] = useFlowNodes(view, selectRequest, onMoveNodes)

  function cancelHold() {
    if (hold.current) clearTimeout(hold.current.timer)
    hold.current = null
  }

  // Long-press on empty canvas (touch) places a new concept there.
  function handlePointerDown(event) {
    if (event.pointerType === 'mouse' || !event.target.classList.contains('react-flow__pane')) return
    if (hold.current) {
      cancelHold()
      return
    }
    const start = { x: event.clientX, y: event.clientY }
    hold.current = {
      start,
      timer: setTimeout(() => {
        hold.current = null
        navigator.vibrate?.(8)
        onCreateAt(flow.screenToFlowPosition(start))
      }, holdMs),
    }
  }

  function handlePointerMove(event) {
    const start = hold.current?.start
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 10) cancelHold()
  }

  function handleDoubleClick(event) {
    if (!event.target.classList.contains('react-flow__pane')) return
    onCreateAt(flow.screenToFlowPosition({ x: event.clientX, y: event.clientY }))
  }

  function handleConnectEnd(event, state) {
    const source = state.fromNode?.id
    const target = state.toNode?.id ?? nodeIdAt(event)
    if (source && target && source !== target) onLinkRequest(source, target)
  }

  return (
    <div
      className={`tree-canvas${searching ? ' is-searching' : ''}`}
      onDoubleClick={handleDoubleClick}
      onPointerCancel={cancelHold}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={cancelHold}
    >
      <TreeMarkers />
      <ReactFlow
        aria-label="Knowledge Tree canvas"
        connectionRadius={28}
        deleteKeyCode={null}
        edgeTypes={edgeTypes}
        edgesFocusable={false}
        edges={edges}
        fitView={!isPhone}
        fitViewOptions={initialFit}
        maxZoom={2}
        minZoom={0.15}
        nodeDragThreshold={4}
        selectNodesOnDrag={false}
        nodeTypes={nodeTypes}
        nodes={nodes}
        onConnectEnd={handleConnectEnd}
        onEdgesChange={onEdgesChange}
        onNodeClick={onNodeClick}
        onNodesChange={onNodesChange}
        onPaneClick={onPaneClick}
        onPaneContextMenu={(event) => event.preventDefault()}
        onSelectionChange={onSelectionChange}
        onlyRenderVisibleElements
        proOptions={proOptions}
        zoomOnDoubleClick={false}
      >
        <Background color="var(--tree-dots)" gap={22} size={1.2} />
        {!isPhone && (
          <MiniMap
            ariaLabel="Overview of the Knowledge Tree"
            nodeBorderRadius={10}
            nodeClassName={minimapClass}
            pannable
            position="top-right"
            style={minimapSize}
            zoomable
          />
        )}
        <Panel className="tree-zoom" position="bottom-left">
          <button aria-label="Zoom in" className="tree-tool" onClick={() => flow.zoomIn({ duration: motion(180) })} type="button">
            <ZoomIn aria-hidden="true" size={17} />
          </button>
          <button aria-label="Zoom out" className="tree-tool" onClick={() => flow.zoomOut({ duration: motion(180) })} type="button">
            <ZoomOut aria-hidden="true" size={17} />
          </button>
          <button aria-label="Fit the whole tree on screen" className="tree-tool" onClick={() => flow.fitView({ ...fitOptions, duration: motion(320) })} type="button">
            <Maximize aria-hidden="true" size={16} />
          </button>
        </Panel>
      </ReactFlow>
    </div>
  )
}

export default memo(KnowledgeGraph)
