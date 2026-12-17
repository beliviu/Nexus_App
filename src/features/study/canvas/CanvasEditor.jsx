import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { ConnectionMode, MarkerType, Panel, ReactFlow, ReactFlowProvider, useNodesState, useReactFlow } from '@xyflow/react'
import '@xyflow/react/dist/style.css'
import BlockDialogs from './BlockDialogs.jsx'
import BlockNode from './BlockNode.jsx'
import CalculatorPanel, { emptyCalculation } from '../editor/CalculatorPanel.jsx'
import CanvasToolbar from './CanvasToolbar.jsx'
import LinkEdge from './LinkEdge.jsx'
import EditorToolbar from '../editor/EditorToolbar.jsx'
import PaperLayer from './PaperLayer.jsx'
import SelectionBar from './SelectionBar.jsx'
import { CanvasContext } from './canvasContext.js'
import { canvasBytes, canvasLimits, defaultWidth, sizeState } from './canvasModel.js'
import { addBlock, addChild as addChildBlock, addLink, duplicateBlocks, estimateHeight, moveBlocks, removeBlocks, removeLink, resizeBlock, setBlockColor, setBlockDoc, setLinkLabel, setPaper } from './canvasOps.js'
import { blockTitle, canvasToPlainText } from './canvasText.js'
import { withCanvasSummary } from './canvasSummary.js'
import { rememberPaper } from './paperPreference.js'
import useCanvasBody from './useCanvasBody.js'

const nodeTypes = { block: BlockNode }
const edgeTypes = { link: LinkEdge }
const fullMessage = 'This page is full. Delete something to add more.'
const proOptions = { hideAttribution: true }
const doubleTapMs = 400
const doubleTapPx = 30

const arrowStep = 10
const arrows = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }
const colourable = (block) => block.kind === 'sticky' || block.kind === 'callout'

function toNode(block, editing, old, selectIds) {
  return {
    id: block.id,
    ariaLabel: blockTitle(block) || 'Empty block',
    type: 'block',
    position: { x: block.x, y: block.y },
    data: { block, editing },
    initialWidth: block.w,
    initialHeight: estimateHeight(block),
    measured: old?.measured,
    selected: selectIds ? selectIds.has(block.id) : Boolean(old?.selected),
    draggable: !editing,
    dragHandle: '.canvas-handle',
    connectable: false,
  }
}

// Which side of each block a line leaves and enters, from where they sit.
function sidesBetween(from, to) {
  const dx = to.x + to.w / 2 - (from.x + from.w / 2)
  const dy = to.y + to.h / 2 - (from.y + from.h / 2)
  if (Math.abs(dx) >= Math.abs(dy)) return dx >= 0 ? ['right', 'left'] : ['left', 'right']
  return dy >= 0 ? ['bottom', 'top'] : ['top', 'bottom']
}

function pointAt(event) {
  const point = event.changedTouches?.[0] ?? event
  return point?.clientX == null ? null : { x: point.clientX, y: point.clientY }
}

function Sheet({ initialBody, onChange, onReady, courseId, noteId }) {
  const sheet = useCanvasBody(initialBody, onChange)
  const { body, apply, getBody, undo, redo, setViewportSilently } = sheet
  const flow = useReactFlow()
  const root = useRef(null)

  const [editingId, setEditingId] = useState(null)
  const [nodes, setNodes, onNodesChange] = useNodesState(body.blocks.map((block) => toNode(block, false, null, null)))
  const [notice, setNotice] = useState('')
  const [dialog, setDialog] = useState(null)
  const [active, setActive] = useState(null)
  const activeEditor = active?.editor ?? null
  const [calculation, setCalculation] = useState(emptyCalculation)
  const [calculatorOpen, setCalculatorOpen] = useState(false)
  const [selectedEdge, setSelectedEdge] = useState(null)

  const pendingSelect = useRef(null)
  const editingRef = useRef(null)
  const flushers = useRef(new Map())
  const editSession = useRef(false)
  const startedEmpty = useRef(null)
  const downState = useRef(null)
  const lastTap = useRef(null)
  const lastArrow = useRef(null)
  editingRef.current = editingId

  // The sheet shows body.blocks; React Flow keeps what it measured and what is selected.
  useEffect(() => {
    setNodes((previous) => {
      const old = new Map(previous.map((node) => [node.id, node]))
      const select = pendingSelect.current
      pendingSelect.current = null
      return body.blocks.map((block) => toNode(block, block.id === editingId, old.get(block.id), select))
    })
  }, [body.blocks, editingId])

  const selectedIds = useMemo(() => nodes.filter((node) => node.selected).map((node) => node.id), [nodes])
  const selectedBlocks = useMemo(() => body.blocks.filter((block) => selectedIds.includes(block.id)), [body.blocks, selectedIds])
  const edges = useMemo(() => {
    const placed = new Map(nodes.map((node) => [node.id, node]))
    const blocksById = new Map(body.blocks.map((block) => [block.id, block]))
    const rect = (id) => {
      const node = placed.get(id)
      const block = blocksById.get(id)
      return node && block ? { x: node.position.x, y: node.position.y, w: block.w, h: node.measured?.height ?? estimateHeight(block) } : null
    }
    return body.links.flatMap((link) => {
      const from = rect(link.from)
      const to = rect(link.to)
      if (!from || !to) return []
      const [sourceHandle, targetHandle] = sidesBetween(from, to)
      return [{
        id: link.id,
        source: link.from,
        target: link.to,
        sourceHandle,
        targetHandle,
        type: 'link',
        data: { label: link.label },
        selected: link.id === selectedEdge,
        markerEnd: { type: MarkerType.ArrowClosed, color: 'var(--canvas-line)' },
        focusable: false,
      }]
    })
  }, [body.links, body.blocks, nodes, selectedEdge])
  const state = useMemo(() => sizeState(body), [body])
  const crowded = body.blocks.length >= canvasLimits.blocks
  const banner = notice || (state === 'full' || crowded ? fullMessage
    : state === 'warn' ? 'This page is getting big. Space for new blocks is running low.' : '')

  // ---- editing ----
  const stopEditing = useCallback(() => {
    const id = editingRef.current
    if (!id) return
    flushers.current.get(id)?.()
    // A block made by a double tap and never typed in goes away again.
    if (startedEmpty.current === id) {
      startedEmpty.current = null
      const current = getBody()
      const block = current.blocks.find((item) => item.id === id)
      if (block && block.kind === 'text' && !canvasToPlainText({ ...current, blocks: [block], links: [] }).trim()) {
        apply((value) => removeBlocks(value, [id]), { record: false })
      }
    }
    editingRef.current = null
    setEditingId(null)
    setCalculatorOpen(false)
    setDialog(null)
  }, [apply, getBody])

  const startEditing = useCallback((id) => {
    if (editingRef.current === id) return
    stopEditing()
    editSession.current = false
    editingRef.current = id
    setEditingId(id)
  }, [stopEditing])

  // One undo step for a whole stretch of typing: the first change is recorded, the rest are not.
  const setDoc = useCallback((id, doc) => {
    const current = getBody()
    const block = current.blocks.find((item) => item.id === id)
    if (!block) return true
    if (JSON.stringify(block.doc) === JSON.stringify(doc)) return true
    const candidate = setBlockDoc(current, id, doc)
    const bytes = canvasBytes(candidate)
    if (bytes > canvasLimits.bytes && bytes > canvasBytes(current)) {
      setNotice(fullMessage)
      return false
    }
    setNotice('')
    apply(candidate, { record: !editSession.current })
    editSession.current = true
    return true
  }, [apply, getBody])

  const resize = useCallback((id, width) => apply((value) => resizeBlock(value, id, width)), [apply])

  const registerFlush = useCallback((id, flush) => {
    if (flush) flushers.current.set(id, flush)
    else flushers.current.delete(id)
  }, [])
  const registerEditor = useCallback((id, editor) => {
    if (editor) setActive({ id, editor })
    else setActive((current) => (current?.id === id ? null : current))
  }, [])

  // ---- lines ----
  const setLabel = useCallback((id, text) => apply((value) => setLinkLabel(value, id, text.trim().slice(0, canvasLimits.labelLength))), [apply])
  const removeLine = useCallback((id) => {
    setSelectedEdge(null)
    apply((value) => removeLink(value, id))
  }, [apply])

  const addChildOf = useCallback((id, side) => {
    stopEditing()
    const result = addChildBlock(getBody(), id, side)
    if (!result) {
      setNotice(fullMessage)
      return
    }
    setNotice('')
    pendingSelect.current = new Set([result.id])
    apply(result.body)
    // Typing carries straight on into the new block, as in a mind map.
    editSession.current = false
    startedEmpty.current = result.id
    editingRef.current = result.id
    setEditingId(result.id)
  }, [apply, getBody, stopEditing])

  const context = useMemo(() => ({
    setDoc,
    resize,
    stopEditing,
    registerFlush,
    registerEditor,
    editMath: ({ type, latex, pos }) => setDialog({ kind: 'math', block: type === 'blockMath', latex, pos }),
    openLink: () => setDialog({ kind: 'link' }),
    addChild: addChildOf,
    setLabel,
    removeLine,
    selectEdge: setSelectedEdge,
  }), [setDoc, resize, stopEditing, registerFlush, registerEditor, addChildOf, setLabel, removeLine])

  // ---- adding ----
  function add(kind, at) {
    // Finish the block being typed in first, so its last words are in the body.
    stopEditing()
    const width = defaultWidth(kind)
    const rect = root.current?.getBoundingClientRect()
    const centre = rect ? flow.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 }) : { x: 0, y: 0 }
    const result = addBlock(getBody(), { kind, at: at ?? { x: centre.x - width / 2, y: centre.y - 60 } })
    if (!result) {
      setNotice(fullMessage)
      return null
    }
    setNotice('')
    pendingSelect.current = new Set([result.id])
    apply(result.body)
    editSession.current = false
    startedEmpty.current = at ? result.id : null
    editingRef.current = result.id
    setEditingId(result.id)
    return result.id
  }

  // ---- pointer handling ----
  function handlePointerDownCapture(event) {
    const element = event.target instanceof Element ? event.target.closest('.react-flow__node') : null
    downState.current = element ? { id: element.dataset.id, wasSelected: element.classList.contains('selected') } : null
    // The drag layer swallows the press, so keys (Delete, arrows) would never reach the sheet.
    if (event.target instanceof Element && !event.target.closest('input, textarea, button, [contenteditable="true"]')) {
      root.current?.focus({ preventScroll: true })
    }
  }

  function handleNodeClick(event, node) {
    setSelectedEdge(null)
    if (editingRef.current === node.id) return
    // Letting go of the move strip or the resize corner is not a tap on the block.
    if (event.target instanceof Element && event.target.closest('.canvas-resize, .canvas-handle, .canvas-plus')) return
    const down = downState.current
    if (down?.id === node.id && down.wasSelected) startEditing(node.id)
    else stopEditing()
  }

  function handlePaneClick(event) {
    stopEditing()
    setSelectedEdge(null)
    const now = Date.now()
    const tap = { time: now, x: event.clientX, y: event.clientY }
    const last = lastTap.current
    lastTap.current = tap
    if (last && now - last.time < doubleTapMs && Math.hypot(tap.x - last.x, tap.y - last.y) < doubleTapPx) {
      lastTap.current = null
      add('text', flow.screenToFlowPosition({ x: tap.x, y: tap.y }))
    }
  }

  function handleDragStop(_event, node, dragged) {
    const block = getBody().blocks.find((item) => item.id === node.id)
    if (!block) return
    const dx = Math.round(node.position.x - block.x)
    const dy = Math.round(node.position.y - block.y)
    if (!dx && !dy) return
    const ids = (dragged?.length ? dragged : [node]).map((item) => item.id)
    apply((value) => moveBlocks(value, ids, dx, dy))
  }

  // ---- acting on the selection ----
  function deleteSelected() {
    if (!selectedIds.length) return
    apply((value) => removeBlocks(value, selectedIds))
  }

  function duplicateSelected() {
    if (!selectedIds.length) return
    const result = duplicateBlocks(getBody(), selectedIds)
    if (!result.ids.length) {
      setNotice(fullMessage)
      return
    }
    setNotice('')
    pendingSelect.current = new Set(result.ids)
    apply(result.body)
  }

  function colourSelected(color) {
    const ids = selectedBlocks.filter(colourable).map((block) => block.id)
    apply((value) => ids.reduce((next, id) => setBlockColor(next, id, color), value))
  }

  function moveSelected(dx, dy) {
    const key = selectedIds.join('|')
    const now = Date.now()
    const again = lastArrow.current?.key === key && now - lastArrow.current.time < 800
    lastArrow.current = { key, time: now }
    // A run of arrow presses is one undo step.
    apply((value) => moveBlocks(value, selectedIds, dx, dy), { record: !again })
  }

  function handleKeyDown(event) {
    const target = event.target instanceof Element ? event.target : null
    if (target?.closest('input, textarea, select, [contenteditable="true"]')) return
    // On a button or menu item the keys do what they do for a button.
    const onControl = Boolean(target?.closest('button, [role="radio"], [role="menuitem"]'))
    const mod = event.ctrlKey || event.metaKey
    if (mod && event.key.toLowerCase() === 'z') {
      event.preventDefault()
      if (event.shiftKey) redo()
      else undo()
      return
    }
    if (mod && event.key.toLowerCase() === 'y') {
      event.preventDefault()
      redo()
      return
    }
    if (onControl || editingRef.current || mod || event.altKey) return
    if ((event.key === 'Delete' || event.key === 'Backspace') && !selectedIds.length && selectedEdge) {
      event.preventDefault()
      removeLine(selectedEdge)
    } else if ((event.key === 'Delete' || event.key === 'Backspace') && selectedIds.length) {
      event.preventDefault()
      deleteSelected()
    } else if (event.key === 'Enter' && selectedIds.length === 1) {
      event.preventDefault()
      startEditing(selectedIds[0])
    } else if (arrows[event.key] && selectedIds.length) {
      event.preventDefault()
      const [x, y] = arrows[event.key]
      moveSelected(x * arrowStep, y * arrowStep)
    } else if (event.key === 'Escape' && selectedIds.length) {
      setNodes((current) => current.map((node) => (node.selected ? { ...node, selected: false } : node)))
    }
  }

  // A line is made by dragging from a + and letting go on any part of another block.
  function handleConnectEnd(event, connection) {
    const point = pointAt(event)
    const fromId = connection?.fromNode?.id
    if (!point || !fromId) return
    const element = document.elementFromPoint(point.x, point.y)
    const toId = element?.closest('.react-flow__node')?.dataset.id
    if (!toId || toId === fromId) return
    const before = getBody()
    const next = addLink(before, fromId, toId)
    if (next.links.length !== before.links.length) apply(next)
  }

  const choosePaper = useCallback((paper) => {
    apply((current) => setPaper(current, paper))
    rememberPaper(paper)
  }, [apply])

  useEffect(() => {
    onReady?.({
      getBody,
      setView: (view) => flow.setViewport(view),
      // Summarise: the summary becomes a block; the normal autosave stores it.
      applySummary: (summary) => {
        stopEditing()
        const next = withCanvasSummary(getBody(), summary)
        if (!next.blocks.some((block) => block.role === 'summary') || canvasBytes(next) > canvasLimits.bytes) {
          throw new Error('This page is full. Delete a block, then summarise again.')
        }
        apply(next)
      },
    })
    return () => onReady?.(null)
  }, [onReady, getBody, flow, apply, stopEditing])

  // ---- the calculator types into the block being edited ----
  function insertCalculation(text) {
    if (!activeEditor || activeEditor.isDestroyed) return
    const { $from } = activeEditor.state.selection
    const before = $from.parent.textBetween(0, $from.parentOffset, undefined, ' ').slice(-1)
    const gap = before && !/[\s(]/.test(before) ? ' ' : ''
    activeEditor.chain().focus().insertContent({ type: 'text', text: gap + text }).run()
  }

  const editing = Boolean(editingId && activeEditor)

  return (
    <CanvasContext.Provider value={context}>
      <div className="canvas-sheet" data-paper={body.paper} onKeyDown={handleKeyDown} onPointerDownCapture={handlePointerDownCapture} ref={root} tabIndex={-1}>
        <ReactFlow
          defaultViewport={body.viewport}
          deleteKeyCode={null}
          connectOnClick={false}
          connectionMode={ConnectionMode.Loose}
          disableKeyboardA11y
          edgeTypes={edgeTypes}
          edges={edges}
          maxZoom={canvasLimits.maxZoom}
          minZoom={canvasLimits.minZoom}
          nodeTypes={nodeTypes}
          nodes={nodes}
          nodesConnectable
          onConnectEnd={handleConnectEnd}
          onEdgeClick={(_event, edge) => { stopEditing(); setSelectedEdge(edge.id) }}
          onMoveEnd={(_event, viewport) => setViewportSilently(viewport)}
          onNodeClick={handleNodeClick}
          onNodeDragStop={handleDragStop}
          onNodesChange={onNodesChange}
          onPaneClick={handlePaneClick}
          onlyRenderVisibleElements
          panOnScroll
          proOptions={proOptions}
          zoomOnDoubleClick={false}
          zoomOnPinch
        >
          <PaperLayer paper={body.paper} />
          <CanvasToolbar
            canRedo={sheet.canRedo}
            canUndo={sheet.canUndo}
            onAdd={(kind) => add(kind)}
            onPaper={choosePaper}
            onRedo={redo}
            onUndo={undo}
            paper={body.paper}
          />
          {editing && (
            <Panel className="canvas-format nodrag nopan nowheel" position="top-left">
              <EditorToolbar
                calculatorOpen={calculatorOpen}
                editor={activeEditor}
                onCalculator={() => setCalculatorOpen((open) => !open)}
                onLink={() => setDialog({ kind: 'link' })}
                onMath={(block) => setDialog({ kind: 'math', block, latex: '', pos: null })}
                onNoteLink={() => setDialog({ kind: 'noteLink' })}
              />
            </Panel>
          )}
          {!editing && selectedIds.length > 0 && (
            <SelectionBar
              canColour={selectedBlocks.some(colourable)}
              colour={selectedBlocks.find(colourable)?.color}
              count={selectedIds.length}
              onColour={colourSelected}
              onDelete={deleteSelected}
              onDuplicate={duplicateSelected}
            />
          )}
          {banner && (
            <Panel className={`canvas-message${!editing && selectedIds.length ? " has-bar" : ""}`} position="bottom-center">
              <p role="status">{banner}</p>
            </Panel>
          )}
        </ReactFlow>
      </div>
      <BlockDialogs
        courseId={courseId}
        dialog={dialog}
        editor={activeEditor}
        noteId={noteId}
        onClose={(refocus) => { setDialog(null); if (refocus) activeEditor?.commands.focus() }}
      />
      {calculatorOpen && editing && (
        <CalculatorPanel
          calc={calculation}
          onChange={setCalculation}
          onClose={(fromKeyboard) => { setCalculatorOpen(false); if (fromKeyboard) activeEditor?.commands.focus() }}
          onInsert={insertCalculation}
        />
      )}
    </CanvasContext.Provider>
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
