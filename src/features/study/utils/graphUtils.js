// Pure helpers for the Knowledge Tree. No React, no database: they take the
// nodes and edges as loaded and work out hierarchy, layout and safety checks.

// parent_of edges point from parent (source) to child (target).
export function buildHierarchy(nodes, edges) {
  const ids = new Set(nodes.map((node) => node.id))
  const childrenOf = new Map(nodes.map((node) => [node.id, []]))
  const parentOf = new Map()

  edges.forEach((edge) => {
    if (edge.relation_type !== 'parent_of') return
    if (!ids.has(edge.source_node_id) || !ids.has(edge.target_node_id)) return
    childrenOf.get(edge.source_node_id).push(edge.target_node_id)
    parentOf.set(edge.target_node_id, edge.source_node_id)
  })

  const roots = nodes.filter((node) => !parentOf.has(node.id)).map((node) => node.id)
  return { childrenOf, parentOf, roots }
}

export function descendantIds(nodeId, childrenOf) {
  const found = new Set()
  const stack = [...(childrenOf.get(nodeId) ?? [])]
  while (stack.length) {
    const id = stack.pop()
    if (found.has(id)) continue
    found.add(id)
    stack.push(...(childrenOf.get(id) ?? []))
  }
  return found
}

export function ancestorIds(nodeId, parentOf) {
  const found = []
  let current = parentOf.get(nodeId)
  while (current && !found.includes(current)) {
    found.push(current)
    current = parentOf.get(current)
  }
  return found
}

// Nodes hidden because an ancestor is collapsed.
export function hiddenByCollapse(collapsedIds, childrenOf) {
  const hidden = new Set()
  collapsedIds.forEach((id) => descendantIds(id, childrenOf).forEach((child) => hidden.add(child)))
  return hidden
}

// The database refuses loops in parent_of and prerequisite_of; this lets the
// UI say so before asking. `source` would point at `target`.
export function wouldCreateCycle(edges, relationType, source, target) {
  if (relationType !== 'parent_of' && relationType !== 'prerequisite_of') return false
  if (source === target) return true
  const next = new Map()
  edges.forEach((edge) => {
    if (edge.relation_type !== relationType) return
    next.set(edge.source_node_id, [...(next.get(edge.source_node_id) ?? []), edge.target_node_id])
  })
  // A loop appears if `source` can already be reached from `target`.
  const seen = new Set()
  const stack = [target]
  while (stack.length) {
    const id = stack.pop()
    if (id === source) return true
    if (seen.has(id)) continue
    seen.add(id)
    stack.push(...(next.get(id) ?? []))
  }
  return false
}

// Whether a link of this kind between the two nodes already exists
// (undirected relations count in either direction).
export function edgeExists(edges, relationType, source, target) {
  const undirected = relationType === 'related_to' || relationType === 'contrasts_with'
  return edges.some((edge) => edge.relation_type === relationType && (
    (edge.source_node_id === source && edge.target_node_id === target)
    || (undirected && edge.source_node_id === target && edge.target_node_id === source)
  ))
}

// Edges touching a node, with the node on the other end.
export function connectionsOf(nodeId, nodes, edges) {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  return edges
    .filter((edge) => edge.source_node_id === nodeId || edge.target_node_id === nodeId)
    .map((edge) => {
      const outgoing = edge.source_node_id === nodeId
      const otherId = outgoing ? edge.target_node_id : edge.source_node_id
      return { edge, outgoing, node: byId.get(otherId) ?? null }
    })
    .filter((connection) => connection.node)
}

// A left-to-right tidy tree: depth sets x, leaves are stacked on y, and
// every parent sits in the middle of its children. Separate trees (and loose
// nodes) are placed one under another. Returns Map(id → { x, y }).
export function layoutTree(nodes, edges, { gapX = 280, gapY = 96 } = {}) {
  const { childrenOf, roots } = buildHierarchy(nodes, edges)
  const positions = new Map()
  let nextRow = 0

  function place(id, depth, trail) {
    // `trail` guards against a loop that slipped in from outside the app.
    if (trail.has(id)) return nextRow
    const path = new Set(trail).add(id)
    const children = (childrenOf.get(id) ?? []).filter((child) => !path.has(child))
    if (!children.length) {
      const y = nextRow * gapY
      nextRow += 1
      positions.set(id, { x: depth * gapX, y })
      return y
    }
    const childYs = children.map((child) => place(child, depth + 1, path))
    const y = (Math.min(...childYs) + Math.max(...childYs)) / 2
    positions.set(id, { x: depth * gapX, y })
    return y
  }

  roots.forEach((rootId) => {
    place(rootId, 0, new Set())
    nextRow += 0.5
  })
  // Anything left (only possible with a loop) still gets a slot.
  nodes.forEach((node) => {
    if (positions.has(node.id)) return
    positions.set(node.id, { x: 0, y: nextRow * gapY })
    nextRow += 1
  })
  return positions
}

// Nodes that still need a position get one from the auto layout; the ones the
// user has placed keep theirs.
export function withLayout(nodes, edges) {
  if (nodes.every((node) => node.position_x != null && node.position_y != null)) {
    return new Map(nodes.map((node) => [node.id, { x: node.position_x, y: node.position_y }]))
  }
  const auto = layoutTree(nodes, edges)
  return new Map(nodes.map((node) => [
    node.id,
    node.position_x != null && node.position_y != null
      ? { x: node.position_x, y: node.position_y }
      : auto.get(node.id),
  ]))
}

// What the user sees as "how well do I know this course".
export function understandingSummary(nodes) {
  const total = nodes.length
  const understood = nodes.filter((node) => node.understanding_status === 'understood').length
  const needsReview = nodes.filter((node) => node.understanding_status === 'review').length
  return { total, understood, needsReview, percent: total ? Math.round((understood / total) * 100) : 0 }
}
