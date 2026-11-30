import { useEffect, useState } from 'react'
import { useAuth } from '../auth/AuthContext.jsx'
import {
  defaultReminderSettings,
  disableReminders,
  enableReminders,
  loadReminderState,
  pushConfigured,
  pushSupported,
  saveReminderSettings,
  sendTestReminder,
} from '../../services/push/push.js'

const options = [
  { key: 'morning_enabled', label: 'Morning summary', time: 'morning_time' },
  { key: 'event_enabled', label: '30 minutes before an event' },
  { key: 'deadline_enabled', label: 'Evening before a deadline (6 PM)' },
  { key: 'habit_enabled', label: 'Unfinished habits', time: 'habit_time' },
]

function describeTest({ devices, delivered, statuses }) {
  if (!devices) return 'No device is registered for your account. Turn reminders off and on again.'
  if (delivered) {
    return `Sent to ${delivered} of ${devices} ${devices === 1 ? 'device' : 'devices'}. It should appear within a few seconds. If it does not, allow notifications for this app in your phone settings.`
  }
  if (statuses.some((status) => status === 401 || status === 403)) {
    return 'The push service refused the keys: VITE_VAPID_PUBLIC_KEY in Vercel does not match VAPID_PUBLIC_KEY and VAPID_PRIVATE_KEY in the Supabase function secrets.'
  }
  if (statuses.some((status) => status === 404 || status === 410)) {
    return 'This device’s subscription had expired and was removed. Turn reminders on again.'
  }
  return `The push service did not accept it (status ${statuses.join(', ')}).`
}

function unavailableReason(mode) {
  if (mode !== 'configured') return 'Phone reminders need a signed-in Supabase account.'
  if (!pushSupported()) {
    return 'This browser cannot receive push notifications. On iPhone, add NEXUS to your Home Screen first, then open it from there.'
  }
  if (!pushConfigured) return 'Reminders are not set up for this deployment yet (VITE_VAPID_PUBLIC_KEY is missing).'
  return ''
}

export default function ReminderPanel() {
  const { user, mode } = useAuth()
  const unavailable = unavailableReason(mode)
  const [settings, setSettings] = useState(defaultReminderSettings)
  const [enabled, setEnabled] = useState(false)
  const [busy, setBusy] = useState(!unavailable)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')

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

  async function runTest() {
    setBusy(true)
    setError('')
    setMessage('')
    try {
      const result = await sendTestReminder()
      if (result.delivered) setMessage(describeTest(result))
      else setError(describeTest(result))
    } catch (testError) {
      setError(testError.message)
    } finally {
      setBusy(false)
    }
  }

  function update(key, value) {
    setSettings((current) => ({ ...current, [key]: value }))
    setMessage('')
  }

  if (unavailable) return <p className="empty-copy" role="status">{unavailable}</p>

  return (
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
      <p className="settings-note">
        Sent 30 minutes before an event, at your morning and habit times, and at 6 PM before a deadline. Nothing is sent when there is nothing to remind you of.
      </p>
      <div className="capture-actions">
        {enabled ? (
          <>
            <button className="secondary-button mic-offset" disabled={busy} onClick={() => run(async () => { await disableReminders(); setEnabled(false) }, 'Reminders are off for this device.')} type="button">
              Turn off
            </button>
            <button className="secondary-button" disabled={busy} onClick={() => runTest()} type="button">
              Send a test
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
      {error && <p className="inline-form-error" role="alert">{error}</p>}
      {message && <p className="capture-reply" role="status">{message}</p>}
    </>
  )
}
