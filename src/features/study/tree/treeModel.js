import { descendantIds } from '../utils/graphUtils.js'
import { nodeTypeById, relationById, statusById } from '../utils/studyConstants.js'

// Hierarchy edges run left to right (parent's right side to child's left).
// Free relations are drawn from whichever sides face each other (see
// RelationEdge); their handles only give React Flow an anchor, and the
// bottom one is the dot a new link is dragged from.
export const handleIds = {
  childOut: 'child-out',
  childIn: 'child-in',
  linkOut: 'link-out',
  linkIn: 'link-in',
}

export const nodeSize = { width: 200, height: 58 }

// Room for the floating toolbar above and the zoom buttons below.
export const fitOptions = { padding: { top: '84px', bottom: '76px', left: '40px', right: '40px' }, maxZoom: 1.1 }

export const prefersReducedMotion = () =>
  window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false

export const motion = (duration) => (prefersReducedMotion() ? 0 : duration)

function sameData(a, b) {
  return a.node === b.node
    && a.childCount === b.childCount
    && a.collapsed === b.collapsed
    && a.hiddenCount === b.hiddenCount
    && a.dimmed === b.dimmed
    && a.match === b.match
}

// Rebuilds React Flow nodes from the stored concepts, keeping the previous
// object whenever nothing about it changed so only those cards re-render.
export function buildFlowNodes(previous, view) {
  const { nodes, positions, childrenOf, collapsed, hidden, matches, searching, selectedId, pending } = view
  const before = new Map(previous.map((item) => [item.id, item]))

  return nodes.map((node) => {
    const old = before.get(node.id)
    const position = pending.get(node.id) ?? positions.get(node.id) ?? { x: 0, y: 0 }
    const childCount = childrenOf.get(node.id)?.length ?? 0
    const isCollapsed = childCount > 0 && collapsed.has(node.id)
    const data = {
      node,
      childCount,
      collapsed: isCollapsed,
      hiddenCount: isCollapsed ? descendantIds(node.id, childrenOf).size : 0,
      dimmed: searching && !matches.has(node.id),
      match: searching && matches.has(node.id),
    }
    const isHidden = hidden.has(node.id)

    if (old && sameData(old.data, data) && old.hidden === isHidden
      && old.position.x === position.x && old.position.y === position.y) {
      return old
    }

    return {
      ...old,
      id: node.id,
      type: 'concept',
      position: { x: position.x, y: position.y },
      data,
      hidden: isHidden,
      selected: old ? old.selected : node.id === selectedId,
      ariaLabel: `${node.title}. ${nodeTypeById[node.node_type]?.label ?? 'Concept'}, ${statusById[node.understanding_status]?.label ?? 'New'}.`,
    }
  })
}

export function buildFlowEdges(previous, { edges, hidden, selectedEdgeId }) {
  const before = new Map(previous.map((item) => [item.id, item]))

  return edges.map((edge) => {
    const old = before.get(edge.id)
    const isHidden = hidden.has(edge.source_node_id) || hidden.has(edge.target_node_id)
    const selected = edge.id === selectedEdgeId
    if (old && old.data.edge === edge && old.hidden === isHidden && old.selected === selected) return old

    const hierarchy = edge.relation_type === 'parent_of'
    return {
      id: edge.id,
      type: hierarchy ? 'hierarchy' : 'relation',
      source: edge.source_node_id,
      target: edge.target_node_id,
      sourceHandle: hierarchy ? handleIds.childOut : handleIds.linkOut,
      targetHandle: hierarchy ? handleIds.childIn : handleIds.linkIn,
      data: { edge },
      hidden: isHidden,
      selected,
      zIndex: hierarchy ? 0 : 1,
      ariaLabel: relationById[edge.relation_type]?.label ?? 'Link',
    }
  })
}

// "Today", "Yesterday", "3 days ago", "Never".
export function reviewedLabel(iso) {
  if (!iso) return 'Never'
  const then = new Date(iso)
  const start = (date) => new Date(date.getFullYear(), date.getMonth(), date.getDate()).getTime()
  const days = Math.round((start(new Date()) - start(then)) / 86400000)
  if (days <= 0) return 'Today'
  if (days === 1) return 'Yesterday'
  if (days < 60) return `${days} days ago`
  return then.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
}

export function readStored(key, fallback) {
  try {
    const raw = window.localStorage.getItem(key)
    return raw == null ? fallback : JSON.parse(raw)
  } catch {
    return fallback
  }
}

export function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage can be blocked; the choice still holds for this visit.
  }
}

// A free spot near `point` so a new card does not land on top of another.
export function freeSpot(point, flowNodes) {
  const spot = { x: Math.round(point.x), y: Math.round(point.y) }
  const taken = (candidate) => flowNodes.some((item) => !item.hidden
    && Math.abs(item.position.x - candidate.x) < nodeSize.width + 24
    && Math.abs(item.position.y - candidate.y) < (item.measured?.height ?? nodeSize.height) + 18)
  for (let step = 0; step < 40 && taken(spot); step += 1) spot.y += nodeSize.height + 24
  return spot
}
