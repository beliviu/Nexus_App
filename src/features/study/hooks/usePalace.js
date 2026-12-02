import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import * as knowledge from '../services/knowledgeService.js'
import { listAllNotes } from '../services/studyService.js'
import { buildPalace } from '../utils/palaceModel.js'
import { useStudy } from './StudyContext.jsx'

// The Mind Palace world, built from the same data as the rest of Study.
// Courses and topics come from StudyContext; concepts and notes load here
// (light columns only). The world is recomputed from data, never stored.
export default function usePalace() {
  const { courses, topics, loading: studyLoading, error: studyError } = useStudy()
  const [nodes, setNodes] = useState([])
  const [notes, setNotes] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const current = ++requestId.current
    try {
      const [loadedKnowledge, loadedNotes] = await Promise.all([knowledge.loadKnowledge(null), listAllNotes()])
      if (current !== requestId.current) return
      setNodes(loadedKnowledge.nodes)
      setNotes(loadedNotes)
      setError('')
    } catch (loadError) {
      if (current === requestId.current) setError(loadError.message)
    } finally {
      if (current === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    load()
  }, [load])

  const palace = useMemo(() => buildPalace({ courses, topics, nodes, notes }), [courses, topics, nodes, notes])

  return {
    palace,
    loading: loading || studyLoading,
    error: error || studyError,
    reload: load,
  }
}
