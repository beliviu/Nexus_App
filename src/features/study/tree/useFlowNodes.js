import { useCallback, useEffect, useRef, useState } from 'react'
import { buildFlowNodes } from './treeModel.js'

const saveDelay = 250

const selectOnly = (id) => (items) => items.map((item) =>
  (Boolean(item.selected) === (item.id === id) ? item : { ...item, selected: item.id === id }))

// React Flow's node list lives here, inside the canvas, so a drag re-renders
// the canvas only. Finished moves (a drag, or a burst of arrow keys) are
// saved in one call. `selectRequest` ({ id }) selects a concept from outside
// the canvas, e.g. a search result; a new object each time, so repeats apply.
export default function useFlowNodes(view, selectRequest, onMoveNodes) {
  const pending = useRef(new Map())
  const timer = useRef(0)
  const selectedRef = useRef(selectRequest?.id ?? null)
  selectedRef.current = selectRequest?.id ?? null
  const [nodes, setNodes] = useState(() => buildFlowNodes([], { ...view, selectedId: selectedRef.current, pending: pending.current }))

  useEffect(() => {
    setNodes((previous) => buildFlowNodes(previous, { ...view, selectedId: selectedRef.current, pending: pending.current }))
  }, [view])

  useEffect(() => {
    if (selectRequest) setNodes(selectOnly(selectRequest.id))
  }, [selectRequest])

  const flush = useCallback(() => {
    clearTimeout(timer.current)
    const moves = [...pending.current.values()]
    if (!moves.length) return
    pending.current.clear()
    onMoveNodes(moves).catch(() => {})
  }, [onMoveNodes])

  useEffect(() => flush, [flush])

  const onNodesChange = useCallback((changes) => {
    let moved = false
    for (const change of changes) {
      if (change.type === 'position' && change.position && change.dragging === false) {
        pending.current.set(change.id, { id: change.id, x: change.position.x, y: change.position.y })
        moved = true
      }
    }
    setNodes((current) => changes.applyTo(current))
    if (moved) {
      clearTimeout(timer.current)
      timer.current = setTimeout(flush, saveDelay)
    }
  }, [flush])

  return [nodes, onNodesChange]
}
