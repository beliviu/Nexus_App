import { useEffect } from 'react'
import { Timer } from 'lucide-react'
import { useFocusTimer } from './FocusContext.jsx'
import { formatCountdown, modes } from './timer.js'

// Just an icon until a session is active, then a small live countdown.
export default function FocusButton() {
  const { state, remaining, finished, openTimer } = useFocusTimer()
  const active = state.status !== 'idle'
  const countdown = formatCountdown(remaining)

  useEffect(() => {
    if (state.status !== 'running') return undefined
    const original = document.title
    return () => { document.title = original }
  }, [state.status])

  useEffect(() => {
    if (state.status === 'running') document.title = `${countdown} · ${modes[state.mode].label}`
  }, [countdown, state.mode, state.status])

  return (
    <button
      aria-label={active ? `Focus timer, ${countdown} left` : 'Focus timer'}
      className={active ? `focus-pill is-${state.status}${state.mode === 'focus' ? '' : ' is-break'}` : 'icon-button'}
      onClick={openTimer}
      title="Focus timer"
      type="button"
    >
      <Timer size={active ? 15 : 18} />
      {active && <span>{countdown}</span>}
      {!active && finished && <i className="notification-dot" />}
    </button>
  )
}
