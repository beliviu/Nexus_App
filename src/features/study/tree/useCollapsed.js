import { useEffect, useState } from 'react'
import { readStored, writeStored } from './treeModel.js'

// Folded branches, remembered per course (or for "All courses"). The tree
// view is re-mounted when the course changes, so the key is fixed here.
export default function useCollapsed(scope) {
  const key = `nexus-tree-collapsed:${scope}`
  const [collapsed, setCollapsed] = useState(() => new Set(readStored(key, [])))

  useEffect(() => {
    writeStored(key, [...collapsed])
  }, [collapsed, key])

  return [collapsed, setCollapsed]
}
