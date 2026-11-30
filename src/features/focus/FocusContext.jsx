import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import { playChime, prepareSound, showEndNotification } from './alerts.js'
import HourglassFocusDialog from './HourglassFocusDialog.jsx'
import SunFocusDialog from './SunFocusDialog.jsx'
import * as timer from './timer.js'

const FocusContext = createContext(null)
const settingsKey = 'nexus-focus-settings'

function readStored(key) {
  try {
    return JSON.parse(window.localStorage.getItem(key))
  } catch {
    return null
  }
}

function writeStored(key, value) {
  try {
    window.localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Without storage the timer still works until the page is closed.
  }
}

// Lives above the pages, so the timer keeps running while you move around.
export function FocusProvider({ children }) {
  const { user } = useAuth()
  const stateKey = `nexus-focus-${user?.id ?? 'local'}`
  const [settings, setSettings] = useState(() => timer.readSettings(readStored(settingsKey)))
  const [state, setState] = useState(() => timer.readState(readStored(stateKey)))
  const [now, setNow] = useState(() => Date.now())
  const [finished, setFinished] = useState(null)
  const [open, setOpen] = useState(false)
  const stateRef = useRef(state)
  const settingsRef = useRef(settings)
  settingsRef.current = settings

  const apply = useCallback((next) => {
    stateRef.current = next
    setState(next)
    setNow(Date.now())
    writeStored(stateKey, next)
  }, [stateKey])

  const advance = useCallback(() => {
    const current = settingsRef.current
    const result = timer.tick(stateRef.current, current, Date.now())
    if (!result.finished) {
      setNow(Date.now())
      return
    }
    apply(result.state)
    setFinished(result.finished)
    if (current.sound) playChime()
    if (current.vibrate) navigator.vibrate?.([200, 100, 200])
    if (current.notify) showEndNotification(result.finished).catch((error) => console.warn(error.message))
  }, [apply])

  useEffect(() => {
    if (state.status !== 'running') return undefined
    advance()
    const interval = window.setInterval(advance, 500)
    // Background tabs are throttled; catch up as soon as the app is visible.
    document.addEventListener('visibilitychange', advance)
    return () => {
      window.clearInterval(interval)
      document.removeEventListener('visibilitychange', advance)
    }
  }, [advance, state.status])

  const keepScreenOn = settings.keepAwake && state.status === 'running'
  useEffect(() => {
    if (!keepScreenOn || !navigator.wakeLock) return undefined
    let lock
    let active = true
    async function acquire() {
      if (document.visibilityState !== 'visible') return
      try {
        const next = await navigator.wakeLock.request('screen')
        if (active) lock = next
        else await next.release()
      } catch {
        // The browser may refuse, for example on low battery.
      }
    }
    void acquire()
    document.addEventListener('visibilitychange', acquire)
    return () => {
      active = false
      document.removeEventListener('visibilitychange', acquire)
      lock?.release().catch(() => {})
    }
  }, [keepScreenOn])

  const remaining = timer.remainingTime(state, settings, now)

  const value = {
    state,
    settings,
    remaining,
    progress: timer.sessionProgress(state, settings, now),
    finished,
    openTimer: () => setOpen(true),
    start() {
      prepareSound()
      setFinished(null)
      apply(timer.start(stateRef.current, settings, Date.now()))
    },
    pause: () => apply(timer.pause(stateRef.current, settings, Date.now())),
    reset() {
      setFinished(null)
      apply(timer.reset(stateRef.current))
    },
    skip() {
      setFinished(null)
      apply(timer.skip(stateRef.current, settings))
    },
    switchMode(mode) {
      setFinished(null)
      apply(timer.switchMode(stateRef.current, mode))
    },
    chooseTask: (taskId, taskTitle) => apply({ ...stateRef.current, taskId, taskTitle }),
    updateSettings(patch) {
      const next = timer.readSettings({ ...settings, ...patch })
      setSettings(next)
      writeStored(settingsKey, next)
    },
  }

  return (
    <FocusContext.Provider value={value}>
      {children}
      {open && (settings.style === 'sun'
        ? <SunFocusDialog onClose={() => setOpen(false)} />
        : <HourglassFocusDialog onClose={() => setOpen(false)} />)}
    </FocusContext.Provider>
  )
}

export function useFocusTimer() {
  const value = useContext(FocusContext)
  if (!value) throw new Error('useFocusTimer must be used within FocusProvider.')
  return value
}
