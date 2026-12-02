import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../../auth/AuthContext.jsx'
import * as study from '../services/studyService.js'

// Study's own state, mounted only on /study routes. It holds the small,
// always-needed lists (courses, topics, per-course progress). Notes and
// concepts load on demand in their own hooks, so opening Study never pulls
// a whole library into memory and nothing here touches ProductivityContext.

const StudyContext = createContext(null)

export function StudyProvider({ children }) {
  const { user } = useAuth()
  const userId = user?.id
  const [courses, setCourses] = useState([])
  const [topics, setTopics] = useState([])
  const [stats, setStats] = useState({})
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const requestId = useRef(0)

  const refresh = useCallback(async ({ quiet = false } = {}) => {
    const current = ++requestId.current
    if (!quiet) setLoading(true)
    try {
      const [nextCourses, nextTopics, nextStats] = await Promise.all([
        study.listCourses(),
        study.listTopics(),
        study.loadCourseStats(),
      ])
      if (current !== requestId.current) return
      setCourses(nextCourses)
      setTopics(nextTopics)
      setStats(nextStats)
      setError('')
    } catch (loadError) {
      if (current === requestId.current) setError(loadError.message)
    } finally {
      if (!quiet && current === requestId.current) setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (userId) refresh()
  }, [refresh, userId])

  // Runs a change, then re-reads the lists so every screen agrees.
  const run = useCallback(async (change) => {
    try {
      const result = await change()
      await refresh({ quiet: true })
      return result
    } catch (changeError) {
      setError(changeError.message)
      throw changeError
    }
  }, [refresh])

  const actions = useMemo(() => ({
    createCourse: (input) => run(() => study.createCourse(userId, input)),
    updateCourse: (id, input) => run(() => study.updateCourse(id, input)),
    removeCourse: (id) => run(() => study.removeCourse(id)),
    createTopic: (courseId, input) => run(() => study.createTopic(userId, courseId, input)),
    updateTopic: (id, input) => run(() => study.updateTopic(id, input)),
    removeTopic: (id) => run(() => study.removeTopic(id)),
    clearError: () => setError(''),
  }), [run, userId])

  const value = useMemo(() => ({
    userId,
    courses,
    topics,
    stats,
    loading,
    error,
    refresh,
    ...actions,
  }), [actions, courses, error, loading, refresh, stats, topics, userId])

  return <StudyContext.Provider value={value}>{children}</StudyContext.Provider>
}

export function useStudy() {
  const value = useContext(StudyContext)
  if (!value) throw new Error('useStudy must be used within StudyProvider.')
  return value
}
