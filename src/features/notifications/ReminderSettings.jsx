import { useEffect, useRef, useState } from 'react'
import { BellRing, X } from 'lucide-react'
import { useAuth } from '../auth/AuthContext.jsx'
import {
  defaultReminderSettings,
  disableReminders,
  enableReminders,
  loadReminderState,
  pushConfigured,
  pushSupported,
  saveReminderSettings,
} from '../../services/push/push.js'

const options = [
  { key: 'morning_enabled', label: 'Morning summary', time: 'morning_time' },
  { key: 'event_enabled', label: '30 minutes before an event' },
  { key: 'deadline_enabled', label: 'Evening before a deadline (6 PM)' },
  { key: 'habit_enabled', label: 'Unfinished habits', time: 'habit_time' },
]

function unavailableReason(mode) {
  if (mode !== 'configured') return 'Phone reminders need a signed-in Supabase account.'
  if (!pushSupported()) {
    return 'This browser cannot receive push notifications. On iPhone, add NEXUS to your Home Screen first, then open it from there.'
  }
  if (!pushConfigured) return 'Reminders are not set up for this deployment yet (VITE_VAPID_PUBLIC_KEY is missing).'
  return ''
}

export default function ReminderSettings({ onClose }) {
  const { user, mode } = useAuth()
  const unavailable = unavailableReason(mode)
  const [settings, setSettings] = useState(defaultReminderSettings)
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(!unavailable)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const dialogRef = useRef(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog.open) dialog.showModal()
  }, [])

  useEffect(() => {
    if (unavailable) return undefined
    let active = true
    loadReminderState(user.id)
      .then((state) => {
        if (!active) return
        setSettings(state.settings)
        setEnabled(state.enabled)
      })
      .catch((loadError) => { if (active) setError(loadError.message) })
      .finally(() => { if (active) setBusy(false) })
    return () => { active = false }
  }, [unavailable, user?.id])

  async function run(task, success) {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      await task()
      setMessage(success)
    } catch (taskError) {
      setError(taskError.message)
    } finally {
      setBusy(false)
    }
  }

  function update(key, value) {
    setSettings((current) => ({ ...current, [key]: value }))
    setMessage('')
  }

  return (
    <dialog aria-label="Reminder settings" className="sheet-dialog" onClose={onClose} ref={dialogRef}>
      <div className="sheet-heading">
        <h2><BellRing size={17} /> Phone reminders</h2>
        <button className="icon-button" onClick={onClose} type="button" aria-label="Close reminder settings"><X size={17} /></button>
      </div>

      {unavailable ? (
        <p className="assistant-notice" role="status">{unavailable}</p>
      ) : (
        <>
          <p className="plan-intro">
            {enabled ? 'On for this device. They arrive even when NEXUS is closed.' : 'Off for this device.'}
          </p>
          <ul className="reminder-options">
            {options.map((option) => (
              <li key={option.key}>
                <label>
                  <input checked={settings[option.key]} disabled={busy} onChange={(event) => update(option.key, event.target.checked)} type="checkbox" />
                  {option.label}
                </label>
                {option.time && (
                  <input
                    aria-label={`${option.label} time`}
                    disabled={busy || !settings[option.key]}
                    onChange={(event) => { if (event.target.value) update(option.time, event.target.value) }}
                    type="time"
                    value={settings[option.time]}
                  />
                )}
              </li>
            ))}
          </ul>
          <div className="capture-actions">
            {enabled ? (
              <>
                <button className="secondary-button mic-offset" disabled={busy} onClick={() => run(async () => { await disableReminders(); setEnabled(false) }, 'Reminders are off for this device.')} type="button">
                  Turn off
                </button>
                <button className="primary-button" disabled={busy} onClick={() => run(() => saveReminderSettings(user.id, settings), 'Saved.')} type="button">
                  Save
                </button>
              </>
            ) : (
              <button className="primary-button" disabled={busy} onClick={() => run(async () => { await enableReminders(user.id, settings); setEnabled(true) }, 'Reminders are on.')} type="button">
                {busy ? 'Please wait…' : 'Turn on reminders'}
              </button>
            )}
          </div>
        </>
      )}
      {error && <p className="inline-form-error" role="alert">{error}</p>}
      {message && <p className="capture-reply" role="status">{message}</p>}
    </dialog>
  )
}
