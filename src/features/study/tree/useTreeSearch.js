import { useEffect, useMemo, useRef, useState } from 'react'
import { fitOptions, motion } from './treeModel.js'

// Concept search: matches are highlighted and framed after a short pause;
// Enter (or the arrows) jumps from one match to the next.
export default function useTreeSearch({ nodes, hidden, flow, focusNode }) {
  const [query, setQuery] = useState('')
  const [matchIndex, setMatchIndex] = useState(-1)
  const needle = query.trim().toLowerCase()
  const matchIds = useMemo(() => (needle
    ? nodes.filter((node) => node.title.toLowerCase().includes(needle)).map((node) => node.id)
    : []), [needle, nodes])
  const matchSet = useMemo(() => new Set(matchIds), [matchIds])
  const matchKey = matchIds.join(',')
  const hiddenRef = useRef(hidden)
  hiddenRef.current = hidden
  const matchRef = useRef(matchIds)
  matchRef.current = matchIds

  // Re-frames when the set of matches changes, not when a branch folds or
  // a matching concept is edited.
  useEffect(() => {
    setMatchIndex(-1)
    if (!matchKey || needle.length < 2) return undefined
    const timer = setTimeout(() => {
      const visible = matchRef.current.filter((id) => !hiddenRef.current.has(id)).slice(0, 60)
      if (visible.length) flow.fitView({ ...fitOptions, nodes: visible.map((id) => ({ id })), duration: motion(360) })
    }, 380)
    return () => clearTimeout(timer)
  }, [flow, matchKey, needle.length])

  function step(direction) {
    if (!matchIds.length) return
    const next = matchIndex < 0
      ? (direction > 0 ? 0 : matchIds.length - 1)
      : (matchIndex + direction + matchIds.length) % matchIds.length
    setMatchIndex(next)
    focusNode(matchIds[next])
  }

  return {
    needle,
    matchSet,
    toolbar: { query, onQuery: setQuery, matchCount: matchIds.length, matchIndex, onStep: step },
  }
}
