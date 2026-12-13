import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { cleanDay } from './dayGuide.js'
import { fetchDay, hasSavedDay, loadDay, pushDay, saveDay } from './daySettings.js'

export default function useDay() {
  const { user } = useAuth()
  const [day, setDay] = useState(loadDay)
  const [syncError, setSyncError] = useState('')
  const latest = useRef(day)
  const edited = useRef(false)

  function keep(next) {
    latest.current = next
    setDay(next)
    saveDay(next)
  }

  useEffect(() => {
    let active = true
    fetchDay(user?.id)
      // A change made while loading wins over what was loaded.
      .then((remote) => {
        if (!active || edited.current) return undefined
        if (remote) return keep(remote)
        // Settings chosen before they moved to the account are copied there.
        return hasSavedDay() ? pushDay(latest.current, user?.id) : undefined
      })
      // Offline or an older database: the copy on this device is used.
      .catch(() => {})
    return () => { active = false }
  }, [user?.id])

  function changeDay(updates) {
    edited.current = true
    const next = cleanDay({ ...latest.current, ...updates })
    keep(next)
    pushDay(next, user?.id)
      .then(() => setSyncError(''))
      .catch((error) => setSyncError(`Saved on this device only: ${error.message}`))
  }

  return { day, changeDay, syncError }
}
