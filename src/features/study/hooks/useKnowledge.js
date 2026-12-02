import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as knowledge from '../services/knowledgeService.js'
import { buildHierarchy, edgeExists, wouldCreateCycle } from '../utils/graphUtils.js'
import { useStudy } from './StudyContext.jsx'

// The Knowledge Tree of one course, or of every course when courseId is null.
//
// Changes apply to the screen at once (so dragging and linking feel instant)
// and are confirmed by the database; if the database refuses, the change is
// rolled back by reloading and the error is thrown so the UI can show it.
export default function useKnowledge(courseId = null) {
  const { userId, refresh: refreshStudy } = useStudy()
  const [nodes, setNodes] = useState([])
  const [edges, setEdges] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestId = useRef(0)
  const edgesRef = useRef(edges)
  edgesRef.current = edges
  // Every link of the user, including ones to other courses, for the rule checks.
  const allEdgesRef = useRef([])

  const load = useCallback(async () => {
    const current = ++requestId.current
    try {
      const next = await knowledge.loadKnowledge(courseId)
      if (current !== requestId.current) return
      setNodes(next.nodes)
      setEdges(next.edges)
      allEdgesRef.current = next.allEdges
      setError('')
    } catch (loadError) {
      if (current === requestId.current) setError(loadError.message)
    } finally {
      if (current === requestId.current) setLoading(false)
    }
  }, [courseId])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  const hierarchy = useMemo(() => buildHierarchy(nodes, edges), [nodes, edges])

  // Re-reads the tree after a change that touches several rows.
  const settle = useCallback(async () => {
    await Promise.all([load(), refreshStudy({ quiet: true })])
  }, [load, refreshStudy])

  const guard = useCallback(async (change) => {
    try {
      return await change()
    } catch (changeError) {
      setError(changeError.message)
      load()
      throw changeError
    }
  }, [load])

  const createNode = useCallback((input, position = null) => guard(async () => {
    const node = await knowledge.createNode(userId, input.course_id ?? courseId, input, position)
    setNodes((current) => [...current, node])
    refreshStudy({ quiet: true })
    return node
  }), [courseId, guard, refreshStudy, userId])

  const updateNode = useCallback((id, input) => guard(async () => {
    const node = await knowledge.updateNode(id, input)
    setNodes((current) => current.map((item) => (item.id === id ? node : item)))
    refreshStudy({ quiet: true })
    return node
  }), [guard, refreshStudy])

  const markReviewed = useCallback((id, status = 'understood') => guard(async () => {
    const node = await knowledge.markReviewed(id, status)
    setNodes((current) => current.map((item) => (item.id === id ? node : item)))
    refreshStudy({ quiet: true })
    return node
  }), [guard, refreshStudy])

  // moves: [{ id, x, y }]
  const moveNodes = useCallback((moves) => guard(async () => {
    const byId = new Map(moves.map((move) => [move.id, move]))
    setNodes((current) => current.map((node) => {
      const move = byId.get(node.id)
      return move ? { ...node, position_x: Math.round(move.x), position_y: Math.round(move.y) } : node
    }))
    await knowledge.moveNodes(moves)
  }), [guard])

  // Deleting a concept removes its links. With `keepChildren`, its children
  // move up to its own parent instead of becoming loose roots.
  const removeNode = useCallback((id, { keepChildren = false } = {}) => guard(async () => {
    const { childrenOf, parentOf } = buildHierarchy(nodes, edgesRef.current)
    const children = childrenOf.get(id) ?? []
    const grandparent = parentOf.get(id)
    await knowledge.removeNode(id)
    if (keepChildren && grandparent) {
      await Promise.all(children.map((child) => knowledge.createEdge(userId, {
        source_node_id: grandparent,
        target_node_id: child,
        relation_type: 'parent_of',
      })))
    }
    await settle()
  }), [guard, nodes, settle, userId])

  // Checks the same rules as the database first, so the message is instant.
  const checkEdge = useCallback((input) => {
    if (input.source_node_id === input.target_node_id) return 'A concept cannot be linked to itself.'
    if (edgeExists(allEdgesRef.current, input.relation_type, input.source_node_id, input.target_node_id)) {
      return 'Those concepts are already linked this way.'
    }
    if (input.relation_type === 'parent_of') {
      const hasParent = allEdgesRef.current.some((edge) =>
        edge.relation_type === 'parent_of' && edge.target_node_id === input.target_node_id)
      if (hasParent) return 'That concept already has a parent. Remove its current parent link first.'
    }
    if (wouldCreateCycle(allEdgesRef.current, input.relation_type, input.source_node_id, input.target_node_id)) {
      return input.relation_type === 'parent_of'
        ? 'That link would make a loop in your hierarchy.'
        : 'That link would make a loop in your prerequisites.'
    }
    return ''
  }, [])

  const createEdge = useCallback((input) => guard(async () => {
    const problem = checkEdge(input)
    if (problem) throw new Error(problem)
    const edge = await knowledge.createEdge(userId, input)
    allEdgesRef.current = [...allEdgesRef.current, edge]
    setEdges((current) => [...current, edge])
    return edge
  }), [checkEdge, guard, userId])

  const updateEdge = useCallback((id, input) => guard(async () => {
    const edge = await knowledge.updateEdge(id, input)
    setEdges((current) => current.map((item) => (item.id === id ? edge : item)))
    return edge
  }), [guard])

  const removeEdge = useCallback((id) => guard(async () => {
    await knowledge.removeEdge(id)
    allEdgesRef.current = allEdgesRef.current.filter((edge) => edge.id !== id)
    setEdges((current) => current.filter((edge) => edge.id !== id))
  }), [guard])

  return {
    nodes,
    edges,
    hierarchy, // { childrenOf, parentOf, roots }
    loading,
    error,
    reload: load,
    clearError: () => setError(''),
    createNode,
    updateNode,
    markReviewed,
    moveNodes,
    removeNode,
    checkEdge, // returns '' if the link is allowed, otherwise the reason it is not
    createEdge,
    updateEdge,
    removeEdge,
  }
}
