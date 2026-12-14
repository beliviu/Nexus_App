import { useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { cleanLook, resetLayout as withoutLayout, withClock, withItem, withReminder, withWidget } from './homeLayout.js'
import { fetchLook, loadLook, pushLook, saveLook } from './homeLookStore.js'

const pushDelay = 800 // a drag changes the look many times; only the last is sent

export default function useHomeLook() {
  const { user } = useAuth()
  const [look, setLook] = useState(loadLook)
  const [syncError, setSyncError] = useState('')
  const latest = useRef(look)
  const edited = useRef(false)
  const timer = useRef(null)
  const pending = useRef(null)
  const mounted = useRef(true)

  function keep(next) {
    latest.current = next
    setLook(next)
    saveLook(next)
  }

  function send(next) {
    return pushLook(next)
      .then(() => { if (mounted.current) setSyncError('') })
      .catch((error) => { if (mounted.current) setSyncError(`Saved on this device only: ${error.message}`) })
  }

  useEffect(() => {
    let active = true
    fetchLook()
      // A change made while loading wins over what was loaded.
      .then((remote) => {
        if (!active || edited.current || remote === undefined) return undefined
        if (remote) return keep(remote)
        // A look chosen before it moved to the account is copied there.
        const changed = JSON.stringify(latest.current) !== JSON.stringify(cleanLook(null))
        return changed ? pushLook(latest.current) : undefined
      })
      // Offline or signed out: the copy on this device is used.
      .catch(() => {})
    return () => { active = false }
  }, [user?.id])

  // Leaving the screen must not lose a change still waiting to be sent.
  useEffect(() => {
    mounted.current = true
    return () => {
      mounted.current = false
      clearTimeout(timer.current)
      if (pending.current) pushLook(pending.current).catch(() => {})
      pending.current = null
    }
  }, [])

  function change(next) {
    edited.current = true
    keep(next)
    pending.current = next
    clearTimeout(timer.current)
    timer.current = setTimeout(() => {
      timer.current = null
      const last = pending.current
      pending.current = null
      if (last) send(last)
    }, pushDelay)
  }

  const setClock = (id) => change(withClock(latest.current, id))
  const setReminder = (id) => change(withReminder(latest.current, id))
  const setWidget = (id) => change(withWidget(latest.current, id))
  const placeItem = (key, item, patch) => change(withItem(latest.current, key, item, patch))
  const resetLayout = (key) => change(withoutLayout(latest.current, key))

  return { look, setClock, setReminder, setWidget, placeItem, resetLayout, syncError }
}
