import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useNodesInitialized, useReactFlow } from '@xyflow/react'
import { Plus } from 'lucide-react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import useMediaQuery from '../../../hooks/useMediaQuery.js'
import useKnowledge from '../hooks/useKnowledge.js'
import { ancestorIds, hiddenByCollapse, layoutTree, withLayout } from '../utils/graphUtils.js'
import KnowledgeGraph from './KnowledgeGraph.jsx'
import TreeDialogs from './TreeDialogs.jsx'
import { TreeActionsContext } from './TreeActionsContext.js'
import TreeHeader from './TreeHeader.jsx'
import TreeInspector, { InspectorHeading, InspectorMeta } from './TreeInspector.jsx'
import TreeLegend from './TreeLegend.jsx'
import { TreeEmpty, TreeFailed, TreeSkeleton } from './TreeStates.jsx'
import TreeToolbar from './TreeToolbar.jsx'
import useCollapsed from './useCollapsed.js'
import useFillHeight from './useFillHeight.js'
import useTreeSearch from './useTreeSearch.js'
import { buildFlowEdges, fitOptions, freeSpot, motion, nodeSize, readStored, writeStored } from './treeModel.js'

const legendKey = 'nexus-tree-legend-seen'

export default function TreeView({ courseId, courses, topics, focusId, onCourseChange, onGenerate, draftState, refreshToken }) {
  const knowledge = useKnowledge(courseId)
  const { nodes, edges, hierarchy, loading, error } = knowledge
  const isPhone = useMediaQuery('(max-width: 860px)')
  const flow = useReactFlow()
  const nodesReady = useNodesInitialized()
  const [collapsed, setCollapsed] = useCollapsed(courseId ?? 'all')
  const [selectedId, setSelectedId] = useState(null)
  const [selectedEdgeId, setSelectedEdgeId] = useState(null)
  const [editingId, setEditingId] = useState(null)
  const [sheetOpen, setSheetOpen] = useState(false)
  const [dialog, setDialog] = useState(null)
  const [legendOpen, setLegendOpen] = useState(() => !readStored(legendKey, false))
  const [selectRequest, setSelectRequest] = useState(null)
  const headingRef = useRef(null)
  const focusInspector = useRef(false)
  const focusHandled = useRef(false)
  const pageRef = useRef(null)
  useFillHeight(pageRef)

  const nodeById = useMemo(() => new Map(nodes.map((node) => [node.id, node])), [nodes])
  const hidden = useMemo(() => hiddenByCollapse(collapsed, hierarchy.childrenOf), [collapsed, hierarchy])
  const positions = useMemo(() => withLayout(nodes, edges), [nodes, edges])
  const selectedNode = selectedId ? nodeById.get(selectedId) ?? null : null
  const hasBranches = nodes.some((node) => hierarchy.childrenOf.get(node.id)?.length)
  const singleCourse = courseId ? courses.find((course) => course.id === courseId) : null
  const courseTitle = (id) => (courseId ? '' : courses.find((course) => course.id === id)?.title ?? '')

  const edgeCache = useRef([])
  const flowEdges = useMemo(() => {
    edgeCache.current = buildFlowEdges(edgeCache.current, { edges, hidden, selectedEdgeId })
    return edgeCache.current
  }, [edges, hidden, selectedEdgeId])

  const onEdgesChange = useCallback((changes) => {
    for (const change of changes) {
      if (change.type !== 'select') continue
      setSelectedEdgeId((current) => (change.selected ? change.id : current === change.id ? null : current))
    }
  }, [])

  // ---- Selection and focus ----

  const onSelectionChange = useCallback(({ nodes: picked }) => {
    const id = picked.length === 1 ? picked[0].id : null
    const active = document.activeElement
    if (id && active?.closest?.('.react-flow__node')?.matches(':focus-visible')) focusInspector.current = true
    setSelectedId(id)
    if (!id) setSheetOpen(false)
  }, [])

  useEffect(() => {
    if (!selectedId || !focusInspector.current) return
    focusInspector.current = false
    if (isPhone) setSheetOpen(true)
    else headingRef.current?.focus({ preventScroll: true })
  }, [isPhone, selectedId])

  const select = useCallback((id) => {
    setSelectedId(id)
    setSelectedEdgeId(null)
    setSelectRequest({ id })
  }, [])

  const centerOn = useCallback((id, point) => {
    const internal = flow.getInternalNode(id)
    const position = point ?? internal?.internals.positionAbsolute
    if (!position) return
    const width = internal?.measured?.width ?? nodeSize.width
    const height = internal?.measured?.height ?? nodeSize.height
    flow.setCenter(position.x + width / 2, position.y + height / 2, {
      zoom: Math.max(flow.getZoom(), 0.9),
      duration: motion(420),
    })
  }, [flow])

  const expandTo = useCallback((id) => {
    const ancestors = ancestorIds(id, hierarchy.parentOf)
    if (!ancestors.some((ancestor) => collapsed.has(ancestor))) return
    setCollapsed((current) => {
      const next = new Set(current)
      ancestors.forEach((ancestor) => next.delete(ancestor))
      return next
    })
  }, [collapsed, hierarchy, setCollapsed])

  const focusNode = useCallback((id) => {
    if (!nodeById.has(id)) return
    expandTo(id)
    select(id)
    centerOn(id)
  }, [centerOn, expandTo, nodeById, select])

  const search = useTreeSearch({ nodes, hidden, flow, focusNode })
  const { needle, matchSet } = search
  const view = useMemo(() => ({
    nodes,
    positions,
    childrenOf: hierarchy.childrenOf,
    collapsed,
    hidden,
    matches: matchSet,
    searching: Boolean(needle),
  }), [collapsed, hidden, hierarchy, matchSet, needle, nodes, positions])

  // First view: the requested concept, or on a phone the start of the first
  // tree at a readable size (fitting everything there makes cards too small).
  useEffect(() => {
    if (focusHandled.current || !nodesReady) return
    focusHandled.current = true
    if (focusId && nodeById.has(focusId)) {
      focusNode(focusId)
      return
    }
    const rootId = hierarchy.roots.find((id) => !hidden.has(id))
    const root = isPhone && rootId ? flow.getInternalNode(rootId) : null
    const rect = document.querySelector('.tree-canvas')?.getBoundingClientRect()
    if (!root || !rect) return
    const zoom = 0.85
    const { x, y } = root.internals.positionAbsolute
    flow.setViewport({ x: 20 - x * zoom, y: rect.height / 2 - (y + (root.measured.height ?? nodeSize.height) / 2) * zoom, zoom })
  }, [flow, focusId, focusNode, hidden, hierarchy, isPhone, nodeById, nodesReady])

  function closeInspector() {
    const id = selectedId
    select(null)
    setEditingId(null)
    const card = id && document.querySelector(`.react-flow__node[data-id="${CSS.escape(id)}"]`)
    card?.focus({ preventScroll: true })
  }

  // ---- Branches and layout ----

  const fitSoon = useCallback(() => {
    setTimeout(() => flow.fitView({ ...fitOptions, duration: motion(360) }), 60)
  }, [flow])

  // A NEXUS Core draft was saved into this course: load it and show it all.
  const { reload } = knowledge
  useEffect(() => {
    if (!refreshToken) return
    reload().then(fitSoon)
  }, [refreshToken]) // eslint-disable-line react-hooks/exhaustive-deps

  const { removeEdge } = knowledge
  const actions = useMemo(() => ({
    toggleBranch: (id) => setCollapsed((current) => {
      const next = new Set(current)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    }),
    removeLink: (id) => {
      setSelectedEdgeId(null)
      removeEdge(id).catch(() => {})
    },
  }), [removeEdge, setCollapsed])

  function expandAll() {
    setCollapsed(new Set())
    fitSoon()
  }

  function collapseAll() {
    setCollapsed(new Set(nodes.filter((node) => hierarchy.childrenOf.get(node.id)?.length).map((node) => node.id)))
    fitSoon()
  }

  async function arrange() {
    const layout = layoutTree(nodes, edges)
    await knowledge.moveNodes([...layout].map(([id, { x, y }]) => ({ id, x, y })))
    setDialog(null)
    fitSoon()
  }

  function toggleLegend() {
    setLegendOpen((open) => !open)
    writeStored(legendKey, true)
  }

  useEffect(() => {
    writeStored(legendKey, true)
  }, [])

  // ---- Creating and linking ----

  function canvasCenter() {
    const rect = document.querySelector('.tree-canvas')?.getBoundingClientRect()
    if (!rect) return { x: 0, y: 0 }
    const point = flow.screenToFlowPosition({ x: rect.left + rect.width / 2, y: rect.top + rect.height / 2 })
    return { x: point.x - nodeSize.width / 2, y: point.y - nodeSize.height / 2 }
  }

  const openCreate = useCallback((point) => {
    setSheetOpen(false)
    setDialog({ kind: 'concept', point })
  }, [])

  const createAt = useCallback((point) => {
    openCreate({ x: point.x - nodeSize.width / 2, y: point.y - nodeSize.height / 2 })
  }, [openCreate])

  const onNodeClick = useCallback(() => {
    if (isPhone) setSheetOpen(true)
  }, [isPhone])

  const onPaneClick = useCallback(() => setSheetOpen(false), [])

  function openAddChild(parent) {
    const children = hierarchy.childrenOf.get(parent.id) ?? []
    const at = flow.getNode(parent.id)?.position ?? { x: 0, y: 0 }
    const lowest = children.reduce((low, id) => Math.max(low, positions.get(id)?.y ?? -Infinity), -Infinity)
    setSheetOpen(false)
    setDialog({
      kind: 'concept',
      parentId: parent.id,
      point: { x: at.x + 280, y: Number.isFinite(lowest) ? lowest + 96 : at.y },
    })
  }

  async function createConcept(input) {
    const { parentId, point } = dialog
    const position = freeSpot(point ?? canvasCenter(), flow.getNodes())
    let node
    try {
      node = await knowledge.createNode(input, position)
    } finally {
      knowledge.clearError()
    }
    if (parentId) {
      if (collapsed.has(parentId)) actions.toggleBranch(parentId)
      await knowledge.createEdge({ source_node_id: parentId, target_node_id: node.id, relation_type: 'parent_of' }).catch(() => {})
    }
    setDialog(null)
    select(node.id)
    centerOn(node.id, position)
  }

  const onLinkRequest = useCallback((sourceId, targetId) => {
    setSheetOpen(false)
    setDialog({ kind: 'link', sourceId, targetId })
  }, [])

  async function createLink(input) {
    try {
      await knowledge.createEdge(input)
    } finally {
      knowledge.clearError()
    }
    setDialog(null)
  }

  async function deleteConcept(options) {
    const id = dialog.nodeId
    try {
      await knowledge.removeNode(id, options)
    } finally {
      knowledge.clearError()
    }
    setDialog(null)
    select(null)
  }

  // ---- Rendering ----

  const defaultCourseId = courseId ?? selectedNode?.course_id ?? (courses.length === 1 ? courses[0].id : '')
  const inspectorProps = selectedNode && {
    node: selectedNode,
    nodes,
    edges,
    editing: editingId === selectedNode.id,
    onEditDone: () => setEditingId(null),
    onStatus: (status) => knowledge.markReviewed(selectedNode.id, status).finally(knowledge.clearError),
    onSave: (input) => knowledge.updateNode(selectedNode.id, input).finally(knowledge.clearError),
    onFocus: focusNode,
    onRemoveLink: actions.removeLink,
    onAddChild: () => openAddChild(selectedNode),
    onConnect: () => {
      setSheetOpen(false)
      setDialog({ kind: 'link', sourceId: selectedNode.id })
    },
    onLocate: () => {
      setSheetOpen(false)
      focusNode(selectedNode.id)
    },
    onDelete: () => {
      setSheetOpen(false)
      setDialog({ kind: 'delete', nodeId: selectedNode.id })
    },
  }

  let board
  if (loading) board = <TreeSkeleton />
  else if (error && !nodes.length) board = <TreeFailed message={error} onRetry={() => { knowledge.clearError(); knowledge.reload() }} />
  else if (!nodes.length) board = <TreeEmpty course={singleCourse} onCreate={() => openCreate(null)} onGenerate={onGenerate} />
  else {
    board = (
      <TreeActionsContext.Provider value={actions}>
        {/* First in the DOM so Tab reaches the tools before the concepts. */}
        <div className="tree-overlay">
          <TreeToolbar
            hasBranches={hasBranches}
            isPhone={isPhone}
            legendOpen={legendOpen}
            onArrange={() => setDialog({ kind: 'arrange' })}
            onCollapseAll={collapseAll}
            onExpandAll={expandAll}
            onLegend={toggleLegend}
            search={search.toolbar}
          />
          {legendOpen && <TreeLegend onClose={toggleLegend} />}
        </div>
        <KnowledgeGraph
          edges={flowEdges}
          isPhone={isPhone}
          onMoveNodes={knowledge.moveNodes}
          selectRequest={selectRequest}
          view={view}
          onCreateAt={createAt}
          onEdgesChange={onEdgesChange}
          onLinkRequest={onLinkRequest}
          onNodeClick={onNodeClick}
          onPaneClick={onPaneClick}
          onSelectionChange={onSelectionChange}
          searching={Boolean(needle)}
        />
        {isPhone && (
          <button aria-label="New concept" className="tree-fab" onClick={() => openCreate(null)} type="button">
            <Plus aria-hidden="true" size={22} />
          </button>
        )}
      </TreeActionsContext.Provider>
    )
  }

  const showPanel = !isPhone && selectedNode && !loading

  return (
    <section className="module-page tree-page" ref={pageRef}>
      <TreeHeader
        courseId={courseId}
        courses={courses}
        draftState={draftState}
        isPhone={isPhone}
        nodes={nodes}
        onCourseChange={onCourseChange}
        onCreate={() => openCreate(null)}
        onGenerate={onGenerate}
        showCreate={!loading && nodes.length > 0}
      />

      {error && nodes.length > 0 && (
        <p className="form-message form-message-error tree-banner" role="alert">
          <span>{error}</span>
          <button className="text-button" onClick={() => { knowledge.clearError(); knowledge.reload() }} type="button">Reload</button>
          <button className="text-button" onClick={knowledge.clearError} type="button">Dismiss</button>
        </p>
      )}

      <div className={`tree-stage${showPanel ? ' has-inspector' : ''}`}>
        <div className="tree-board card">{board}</div>
        {showPanel && (
          <aside
            aria-label={`Details for ${selectedNode.title}`}
            className="tree-inspector card"
            onKeyDown={(event) => {
              if (event.key === 'Escape' && !event.target.closest('input, textarea, select')) closeInspector()
            }}
          >
            <InspectorHeading
              courseTitle={courseTitle(selectedNode.course_id)}
              headingRef={headingRef}
              node={selectedNode}
              onClose={closeInspector}
              onEdit={editingId === selectedNode.id ? null : () => setEditingId(selectedNode.id)}
            />
            <TreeInspector {...inspectorProps} />
          </aside>
        )}
      </div>

      {isPhone && selectedNode && sheetOpen && !dialog && (
        <BottomSheet onClose={() => setSheetOpen(false)} title={selectedNode.title}>
          <InspectorMeta
            courseTitle={courseTitle(selectedNode.course_id)}
            node={selectedNode}
            onEdit={editingId === selectedNode.id ? null : () => setEditingId(selectedNode.id)}
          />
          <TreeInspector {...inspectorProps} />
        </BottomSheet>
      )}

      <TreeDialogs
        courseId={courseId}
        courses={courses}
        defaultCourseId={defaultCourseId}
        dialog={dialog}
        handlers={{ createConcept, createLink, deleteConcept, arrange }}
        onClose={() => setDialog(null)}
        topics={topics}
        tree={{ nodes, edges, hierarchy, nodeById, checkEdge: knowledge.checkEdge }}
      />
    </section>
  )
}
