import { useState } from 'react'
import { useFocusTimer } from '../focus/FocusContext.jsx'
import { settingChoices } from '../focus/timer.js'

const lengths = [
  { key: 'focusMinutes', label: 'Focus', unit: 'min' },
  { key: 'shortMinutes', label: 'Short break', unit: 'min' },
  { key: 'longMinutes', label: 'Long break', unit: 'min' },
  { key: 'longEvery', label: 'Long break after', unit: 'sessions' },
]

const inkColors = [
  { id: 'emerald', label: 'Emerald' },
  { id: 'navy', label: 'Navy' },
  { id: 'black', label: 'Ink black' },
]

const toggles = [
  { key: 'autoStartBreak', label: 'Start breaks automatically' },
  { key: 'autoStartFocus', label: 'Start focus automatically after a break' },
  { key: 'sound', label: 'Play a chime when time is up' },
  { key: 'vibrate', label: 'Vibrate (supported phones)' },
  { key: 'notify', label: 'Show a notification when time is up' },
  { key: 'keepAwake', label: 'Keep the screen on while the timer runs' },
]

export default function TimerPanel() {
  const { settings, updateSettings, openTimer } = useFocusTimer()
  const [error, setError] = useState('')

  async function toggle(key, checked) {
    setError('')
    if (key === 'notify' && checked) {
      if (!('Notification' in window)) {
        setError('This browser does not support notifications.')
        return
      }
      if (await Notification.requestPermission() !== 'granted') {
        setError('Notifications are blocked. Allow them for this site in your browser settings.')
        return
      }
    }
    updateSettings({ [key]: checked })
  }

  return (
    <>
      <span className="settings-label">Timer style</span>
      <div className="segmented" role="radiogroup" aria-label="Timer style">
        <button aria-checked={settings.style === 'ink'} onClick={() => updateSettings({ style: 'ink' })} role="radio" type="button">Ink</button>
        <button aria-checked={settings.style === 'sun'} onClick={() => updateSettings({ style: 'sun' })} role="radio" type="button">Sun</button>
      </div>
      {settings.style === 'ink' && (
        <>
          <span className="settings-label">Ink color</span>
          <div className="ink-swatches" role="radiogroup" aria-label="Ink color">
            {inkColors.map((item) => (
              <button aria-checked={settings.inkColor === item.id} className={`ink-swatch is-${item.id}`} key={item.id} onClick={() => updateSettings({ inkColor: item.id })} role="radio" type="button">
                <span aria-hidden="true" />{item.label}
              </button>
            ))}
          </div>
        </>
      )}
      <div className="productivity-form timer-lengths">
        {lengths.map((item) => (
          <label key={item.key}>
            <span>{item.label}</span>
            <select onChange={(event) => updateSettings({ [item.key]: Number(event.target.value) })} value={settings[item.key]}>
              {settingChoices[item.key].map((value) => <option key={value} value={value}>{value} {item.unit}</option>)}
            </select>
          </label>
        ))}
      </div>
      <ul className="reminder-options settings-toggles">
        {toggles.map((item) => (
          <li key={item.key}>
            <label>
              <input checked={settings[item.key]} onChange={(event) => toggle(item.key, event.target.checked)} type="checkbox" />
              {item.label}
            </label>
          </li>
        ))}
      </ul>
      <p className="settings-note">If your phone locks or closes the app, the alert appears when you open it again. “Keep the screen on” avoids that.</p>
      {error && <p className="inline-form-error" role="alert">{error}</p>}
      <div className="capture-actions">
        <button className="secondary-button" onClick={openTimer} type="button">Open timer</button>
      </div>
    </>
  )
}
