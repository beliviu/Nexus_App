import { useState } from 'react'
import BottomSheet from '../../../components/ui/BottomSheet.jsx'
import useAutoFocus from './useAutoFocus.js'

// One text field in a sheet: naming a topic, renaming a note.
export default function TextPromptDialog({ title, label, initialValue = '', placeholder, submitLabel, maxLength, required = true, hint, onSubmit, onClose }) {
  const focusRef = useAutoFocus()
  const [value, setValue] = useState(initialValue)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  async function handleSubmit(event) {
    event.preventDefault()
    if (required && !value.trim()) {
      setError(`${label} is required.`)
      return
    }
    setBusy(true)
    setError('')
    try {
      await onSubmit(value.trim())
      onClose()
    } catch (submitError) {
      setError(submitError.message)
      setBusy(false)
    }
  }

  return (
    <BottomSheet onClose={onClose} title={title}>
      <form className="productivity-form study-sheet-form" onSubmit={handleSubmit}>
        <label className="field-wide">
          <span>{label}</span>
          <input
            ref={focusRef}
            maxLength={maxLength}
            onChange={(event) => setValue(event.target.value)}
            placeholder={placeholder}
            value={value}
          />
        </label>
        {hint && <p className="study-field-hint field-wide">{hint}</p>}
        {error && <p className="inline-form-error field-wide" role="alert">{error}</p>}
        <div className="study-sheet-actions field-wide">
          <button className="secondary-button" disabled={busy} onClick={onClose} type="button">Cancel</button>
          <button className="primary-button" disabled={busy} type="submit">{busy ? 'Saving…' : submitLabel}</button>
        </div>
      </form>
    </BottomSheet>
  )
}
