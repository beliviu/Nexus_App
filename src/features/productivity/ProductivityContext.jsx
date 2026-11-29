import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import * as repository from '../../services/productivity/repository.js'

const ProductivityContext = createContext(null)
const emptyData = { tasks: [], schedules: [], habits: [], habit_logs: [], goals: [] }

export function ProductivityProvider({ children }) {
  const { user, loading: authLoading, mode } = useAuth()
  const [data, setData] = useState(emptyData)
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const requestId = useRef(0)
  const previousUserId = useRef(user?.id)

  const refresh = useCallback(async ({ quiet = false } = {}) => {
    const currentRequestId = ++requestId.current
    const requestedUserId = user?.id
    if (mode === 'configured' && previousUserId.current !== requestedUserId) {
      setData(emptyData)
      previousUserId.current = requestedUserId
    }
    if (mode === 'incomplete') {
      setData(emptyData)
      setError('Supabase setup is incomplete. Set both VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY.')
      if (!quiet) setLoading(false)
      return
    }
    if (mode === 'configured' && (!user || authLoading)) {
      setData(emptyData)
      if (!quiet) setLoading(false)
      return
    }

    if (!quiet) setLoading(true)
    setError('')
    try {
      const nextData = await repository.loadProductivityData(requestedUserId)
      if (currentRequestId === requestId.current) setData(nextData)
    } catch (loadError) {
      if (currentRequestId === requestId.current) setError(loadError.message)
    } finally {
      if (!quiet && currentRequestId === requestId.current) setLoading(false)
    }
  }, [authLoading, mode, user])

  useEffect(() => {
    refresh()
  }, [refresh])

  const runMutation = useCallback(async (mutation) => {
    setError('')
    setSaving(true)
    try {
      const result = await mutation(user?.id)
      await refresh({ quiet: true })
      return result
    } catch (mutationError) {
      setError(mutationError.message)
      throw mutationError
    } finally {
      setSaving(false)
    }
  }, [refresh, user])

  const actions = useMemo(() => ({
    createTask: (input) => runMutation((userId) => repository.createTask(input, userId)),
    toggleTask: (task) => runMutation((userId) =>
      repository.updateTask(task.id, { completed: !task.completed }, userId),
    ),
    updateTask: (id, input) => runMutation((userId) => repository.updateTask(id, input, userId)),
    removeTask: (id) => runMutation((userId) => repository.removeTask(id, userId)),
    createSchedule: (input) => runMutation((userId) => repository.createSchedule(input, userId)),
    updateSchedule: (id, input) => runMutation((userId) => repository.updateSchedule(id, input, userId)),
    removeSchedule: (id) => runMutation((userId) => repository.removeSchedule(id, userId)),
    createHabit: (input) => runMutation((userId) => repository.createHabit(input, userId)),
    updateHabit: (id, input) => runMutation((userId) => repository.updateHabit(id, input, userId)),
    saveHabitLog: (input) => runMutation((userId) => repository.saveHabitLog(input, userId)),
    removeHabit: (id) => runMutation((userId) => repository.removeHabit(id, userId)),
    createGoal: (input) => runMutation((userId) => repository.createGoal(input, userId)),
    updateGoal: (id, input) => runMutation((userId) => repository.updateGoal(id, input, userId)),
    removeGoal: (id) => runMutation((userId) => repository.removeGoal(id, userId)),
  }), [runMutation])

  const value = useMemo(() => ({
    ...data,
    mode: mode === 'configured' ? 'supabase' : mode,
    loading: loading || (mode === 'configured' && authLoading),
    saving,
    error,
    refresh,
    ...actions,
  }), [actions, authLoading, data, error, loading, mode, refresh, saving])

  return <ProductivityContext.Provider value={value}>{children}</ProductivityContext.Provider>
}

export function useProductivity() {
  const value = useContext(ProductivityContext)
  if (!value) throw new Error('useProductivity must be used within ProductivityProvider.')
  return value
}
