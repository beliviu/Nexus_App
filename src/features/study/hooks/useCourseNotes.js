import { useCallback, useEffect, useRef, useState } from 'react'
import * as study from '../services/studyService.js'
import { useStudy } from './StudyContext.jsx'

// The notes of one course, newest edit first, without their bodies.
// Pass null to list the most recent notes across every course instead.
export default function useCourseNotes(courseId, { recentLimit = 6 } = {}) {
  const { userId, refresh: refreshStudy } = useStudy()
  const [notes, setNotes] = useState([])
  const [canvasIds, setCanvasIds] = useState(() => new Set())
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const load = useCallback(async () => {
    const current = ++requestId.current
    try {
      const [next, canvas] = courseId
        ? await Promise.all([study.listNotes(courseId), study.listCanvasNoteIds(courseId)])
        : [await study.listRecentNotes(recentLimit), []]
      if (current !== requestId.current) return
      setNotes(next)
      setCanvasIds(new Set(canvas))
      setError('')
    } catch (loadError) {
      if (current === requestId.current) setError(loadError.message)
    } finally {
      if (current === requestId.current) setLoading(false)
    }
  }, [courseId, recentLimit])

  useEffect(() => {
    setLoading(true)
    load()
  }, [load])

  const run = useCallback(async (change) => {
    try {
      const result = await change()
      await Promise.all([load(), refreshStudy({ quiet: true })])
      return result
    } catch (changeError) {
      setError(changeError.message)
      throw changeError
    }
  }, [load, refreshStudy])

  return {
    notes,
    canvasIds,
    loading,
    error,
    reload: load,
    // Resolves to the new note (with its id) so the caller can open it. `kind` is 'doc' (default) or 'canvas'.
    createNote: (input = {}) => run(() => study.createNote(userId, { course_id: courseId, ...input })),
    renameNote: (id, input) => run(() => study.updateNoteMeta(id, input)),
    removeNote: (id) => run(() => study.removeNote(id)),
  }
}
