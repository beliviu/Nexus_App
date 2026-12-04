import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { loadKnowledge } from '../services/knowledgeService.js'
import { getNote, listAllNotes } from '../services/studyService.js'
import { buildLibrary } from '../utils/libraryModel.js'
import { useStudy } from './StudyContext.jsx'

// The Mind Library, built from the same data as the rest of Study. Courses and
// topics come from StudyContext; notes (light columns) and concepts load here.
export default function useLibrary() {
  const { courses, topics, loading: studyLoading, error: studyError } = useStudy()
  const [notes, setNotes] = useState([])
  const [nodes, setNodes] = useState([])
  const [edges, setEdges] = useState([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const current = ++requestId.current
    try {
      const [loadedNotes, knowledge] = await Promise.all([listAllNotes(), loadKnowledge(null)])
      if (current !== requestId.current) return
      setNotes(loadedNotes)
      setNodes(knowledge.nodes)
      setEdges(knowledge.edges)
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

  const library = useMemo(() => buildLibrary({ courses, topics, notes }), [courses, topics, notes])

  return { library, nodes, edges, loading: loading || studyLoading, error: error || studyError, reload: load }
}

// The full note behind the book being read. `note` is null until it arrives
// and while another book's note is still loading.
export function useBookNote(noteId) {
  const [state, setState] = useState({ id: null, note: null, error: '' })
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!noteId) return undefined
    let active = true
    setState({ id: noteId, note: null, error: '' })
    getNote(noteId)
      .then((note) => active && setState({ id: noteId, note, error: '' }))
      .catch((error) => active && setState({ id: noteId, note: null, error: error.message }))
    return () => { active = false }
  }, [attempt, noteId])

  const current = state.id === noteId ? state : { note: null, error: '' }
  return {
    note: current.note,
    error: current.error,
    loading: Boolean(noteId) && !current.note && !current.error,
    retry: useCallback(() => setAttempt((value) => value + 1), []),
  }
}
