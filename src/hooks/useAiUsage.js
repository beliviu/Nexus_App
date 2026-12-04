import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useAuth } from '../features/auth/AuthContext.jsx'
import { aiUsedEvent } from '../services/ai/aiEvents.js'
import { historyDays, summarizeUsage } from '../services/ai/usageStats.js'
import { loadUsageRows } from '../services/ai/usageTracker.js'

// The signed-in user's AI usage, kept current: re-read after every AI request
// and when the tab comes back, re-counted each half minute so countdowns move.
//
// `usage` is null in demo mode and until the first load. See summarizeUsage for
// its shape.
export default function useAiUsage() {
  const { user, mode } = useAuth()
  const userId = mode === 'configured' ? user?.id : null
  const [rows, setRows] = useState(null)
  const [error, setError] = useState('')
  const [now, setNow] = useState(() => Date.now())
  const requestId = useRef(0)

  const reload = useCallback(async () => {
    const current = ++requestId.current
    if (!userId) {
      setRows(null)
      return
    }
    try {
      const next = await loadUsageRows(userId, historyDays)
      if (current !== requestId.current) return
      setRows(next)
      setNow(Date.now())
      setError('')
    } catch (loadError) {
      if (current === requestId.current) setError(loadError.message)
    }
  }, [userId])

  useEffect(() => {
    reload()
    const onVisible = () => document.visibilityState === 'visible' && reload()
    window.addEventListener(aiUsedEvent, reload)
    document.addEventListener('visibilitychange', onVisible)
    const timer = setInterval(() => setNow(Date.now()), 30_000)
    return () => {
      window.removeEventListener(aiUsedEvent, reload)
      document.removeEventListener('visibilitychange', onVisible)
      clearInterval(timer)
    }
  }, [reload])

  const usage = useMemo(() => (rows ? summarizeUsage(rows, now) : null), [now, rows])
  return { usage, now, available: Boolean(userId), loading: Boolean(userId) && !rows && !error, error, reload }
}
