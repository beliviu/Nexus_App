// Undo and redo for a Free page. Snapshots are whole bodies; edits are pure,
// so successive bodies share most of their data and this stays small.
export function createHistory(limit = 100) {
  let past = []
  let future = []
  return {
    // Call with the body as it was BEFORE a change.
    push(snapshot) {
      past.push(snapshot)
      if (past.length > limit) past = past.slice(past.length - limit)
      future = []
    },
    undo(current) {
      if (!past.length) return null
      future.push(current)
      return past.pop()
    },
    redo(current) {
      if (!future.length) return null
      past.push(current)
      return future.pop()
    },
    canUndo: () => past.length > 0,
    canRedo: () => future.length > 0,
    clear() {
      past = []
      future = []
    },
  }
}
