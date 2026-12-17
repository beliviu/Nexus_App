import { useCallback, useMemo, useRef, useState } from 'react'
import { normalizeCanvas } from './canvasModel.js'
import { setViewport } from './canvasOps.js'
import { createHistory } from './canvasHistory.js'

// The live body of one Free page. `apply` takes an edit (a function from the
// current body to the next one, or a ready body); it is recorded for undo and
// reported through `onChange`. Moving the view is not an edit: it is kept for
// the next real save and never reported by itself.
export default function useCanvasBody(initialBody, onChange) {
  const [body, setBody] = useState(() => normalizeCanvas(initialBody))
  const bodyRef = useRef(body)
  const history = useMemo(() => createHistory(100), [])
  const [, setTick] = useState(0)
  const changeRef = useRef(onChange)
  changeRef.current = onChange

  const getBody = useCallback(() => bodyRef.current, [])

  const commit = useCallback((next) => {
    bodyRef.current = next
    setBody(next)
    changeRef.current?.(next)
  }, [])

  const apply = useCallback((edit, { record = true } = {}) => {
    const current = bodyRef.current
    const next = typeof edit === 'function' ? edit(current) : edit
    if (!next || next === current) return false
    if (record) history.push(current)
    commit(next)
    setTick((tick) => tick + 1)
    return true
  }, [commit, history])

  const undo = useCallback(() => {
    const previous = history.undo(bodyRef.current)
    if (!previous) return
    // Undo goes back in content, not in where you were looking.
    commit({ ...previous, viewport: bodyRef.current.viewport })
    setTick((tick) => tick + 1)
  }, [commit, history])

  const redo = useCallback(() => {
    const next = history.redo(bodyRef.current)
    if (!next) return
    commit({ ...next, viewport: bodyRef.current.viewport })
    setTick((tick) => tick + 1)
  }, [commit, history])

  const setViewportSilently = useCallback((viewport) => {
    bodyRef.current = setViewport(bodyRef.current, viewport)
  }, [])

  return {
    body,
    getBody,
    apply,
    undo,
    redo,
    canUndo: history.canUndo(),
    canRedo: history.canRedo(),
    setViewportSilently,
  }
}
