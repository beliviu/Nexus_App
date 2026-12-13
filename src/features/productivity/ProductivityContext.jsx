import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { isNetworkError, isOffline, readOffline, saveOffline } from '../../services/offline/cache.js'
import * as repository from '../../services/productivity/repository.js'

const ProductivityContext = createContext(null)

// Once per visit, after the first successful load: save the study notes too.
let studyCopied = false
function keepStudyCopy() {
  if (studyCopied) return
  studyCopied = true
  import('../study/services/offlineCopy.js')
    .then((copy) => copy.saveStudyCopy())
    .catch(() => { studyCopied = false })
}
const emptyData = { tasks: [], schedules: [], habits: [], habit_logs: [], goals: [], notes: [], transactions: [] }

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
    // Show the saved copy at once, then replace it with what the server says.
    const saved = mode === 'configured' ? await readOffline('productivity') : undefined
    if (currentRequestId !== requestId.current) return
    if (saved && !quiet) {
      setData({ ...emptyData, ...saved })
      setLoading(false)
    }
    try {
      if (saved && isOffline()) return
      const { warning = '', ...nextData } = await repository.loadProductivityData(requestedUserId)
      if (currentRequestId === requestId.current) {
        setData({ ...emptyData, ...nextData })
        setError(warning)
        if (mode === 'configured') {
          if (!warning) saveOffline('productivity', nextData)
          keepStudyCopy()
        }
      }
    } catch (loadError) {
      if (currentRequestId === requestId.current && !(saved && isNetworkError(loadError))) setError(loadError.message)
    } finally {
      // Whichever request is the latest ends the loading state.
      if (currentRequestId === requestId.current) setLoading(false)
    }
  }, [authLoading, mode, user])

  useEffect(() => {
    refresh()
  }, [refresh])

  // The Telegram buttons and other devices change the day while the app waits
  // in the background.
  useEffect(() => {
    const onReturn = () => { if (document.visibilityState === 'visible') refresh({ quiet: true }) }
    document.addEventListener('visibilitychange', onReturn)
    return () => document.removeEventListener('visibilitychange', onReturn)
  }, [refresh])

  const runMutation = useCallback(async (mutation) => {
    setError('')
    setSaving(true)
    try {
      if (mode === 'configured' && isOffline()) {
        throw new Error('You are offline. Changes need a connection.')
      }
      const result = await mutation(user?.id)
      await refresh({ quiet: true })
      return result
    } catch (mutationError) {
      setError(mutationError.message)
      throw mutationError
    } finally {
      setSaving(false)
    }
  }, [mode, refresh, user])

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
    removeScheduleSeries: (seriesId) => runMutation((userId) => repository.removeScheduleSeries(seriesId, userId)),
    createHabit: (input) => runMutation((userId) => repository.createHabit(input, userId)),
    updateHabit: (id, input) => runMutation((userId) => repository.updateHabit(id, input, userId)),
    saveHabitLog: (input) => runMutation((userId) => repository.saveHabitLog(input, userId)),
    removeHabit: (id) => runMutation((userId) => repository.removeHabit(id, userId)),
    createGoal: (input) => runMutation((userId) => repository.createGoal(input, userId)),
    updateGoal: (id, input) => runMutation((userId) => repository.updateGoal(id, input, userId)),
    removeGoal: (id) => runMutation((userId) => repository.removeGoal(id, userId)),
    createNote: (input) => runMutation((userId) => repository.createNote(input, userId)),
    updateNote: (id, input) => runMutation((userId) => repository.updateNote(id, input, userId)),
    moveNotes: (moves) => runMutation((userId) => repository.moveNotes(moves, userId)),
    removeNote: (id) => runMutation((userId) => repository.removeNote(id, userId)),
    createTransaction: (input) => runMutation((userId) => repository.createTransaction(input, userId)),
    updateTransaction: (id, input) => runMutation((userId) => repository.updateTransaction(id, input, userId)),
    removeTransaction: (id) => runMutation((userId) => repository.removeTransaction(id, userId)),
    applyAssistantUpdate: (entity, id, changes, expectedUpdatedAt) => runMutation((userId) =>
      repository.applyAssistantUpdate(entity, id, changes, expectedUpdatedAt, userId),
    ),
    applyAssistantDelete: (entity, id, expectedUpdatedAt) => runMutation((userId) =>
      repository.applyAssistantDelete(entity, id, expectedUpdatedAt, userId),
    ),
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
